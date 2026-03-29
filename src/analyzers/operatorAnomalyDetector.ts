/**
 * 操作者维度异常检测器
 * 检测修改频率异常、代写风险、操作者与科室关联异常
 */

import { AuditLog, AnomalyResult, OperatorAnomalyResult, AnomalySeverity } from '../types/audit.js';

/**
 * 默认配置
 */
const DEFAULT_MAX_DAILY_MODIFICATIONS = 50;
const DEFAULT_GHOST_WRITE_THRESHOLD = 0.3;

/**
 * 根据异常分数计算严重程度
 */
function calculateSeverity(score: number): AnomalySeverity {
  if (score >= 0.8) return 'critical';
  if (score >= 0.6) return 'high';
  if (score >= 0.4) return 'medium';
  return 'low';
}

/**
 * 获取日期部分（YYYY-MM-DD）
 */
function getDateStr(timestamp: string): string {
  return timestamp.split('T')[0];
}

/**
 * 统计每个操作者的修改频率
 */
interface OperatorStats {
  operator_id: string;
  total_modifications: number;
  modified_records: Set<string>;
  modified_fields: Set<string>;
  modified_depts: Set<string>;
  by_date: Map<string, number>;
  ghost_write_count: number; // 修改他人病历的次数
  self_write_count: number;  // 修改自己病历的次数
}

function computeOperatorStats(logs: AuditLog[]): Map<string, OperatorStats> {
  const statsMap = new Map<string, OperatorStats>();

  for (const log of logs) {
    if (!statsMap.has(log.operator_id)) {
      statsMap.set(log.operator_id, {
        operator_id: log.operator_id,
        total_modifications: 0,
        modified_records: new Set(),
        modified_fields: new Set(),
        modified_depts: new Set(),
        by_date: new Map(),
        ghost_write_count: 0,
        self_write_count: 0,
      });
    }

    const stats = statsMap.get(log.operator_id)!;
    stats.total_modifications++;
    stats.modified_records.add(log.record_id);
    stats.modified_fields.add(log.field_name);
    stats.modified_depts.add(log.record_dept);

    const dateStr = getDateStr(log.timestamp);
    stats.by_date.set(dateStr, (stats.by_date.get(dateStr) || 0) + 1);

    // 判断是否为代写：这里简化处理
    // 简化假设：操作者ID与record_id有某种对应规则
    // 实际需要从外部系统获取真实的责任医生映射
    // 这里用一个简单的启发式规则：如果 operator_id 的前两位与 record_id 的前两位不同，则认为是修改他人
    // 这种判断方式在实际应用中需要根据医院的具体ID编码规则来定制
    const isOtherRecord = log.operator_id.substring(0, 2) !== log.record_id.substring(0, 2);

    if (isOtherRecord) {
      stats.ghost_write_count++;
    } else {
      stats.self_write_count++;
    }
  }

  return statsMap;
}

/**
 * 检测修改频率异常的操作者
 * 识别修改量远超均值的操作者
 */
function detectHighFrequencyOperators(
  _logs: AuditLog[],
  statsMap: Map<string, OperatorStats>,
  maxDailyModifications: number = DEFAULT_MAX_DAILY_MODIFICATIONS
): OperatorAnomalyResult[] {
  const results: OperatorAnomalyResult[] = [];

  if (statsMap.size === 0) return results;

  // 计算平均修改次数
  let totalMods = 0;
  for (const stats of statsMap.values()) {
    totalMods += stats.total_modifications;
  }
  const avgModifications = totalMods / statsMap.size;

  // 计算标准差
  let sumSquaredDiff = 0;
  for (const stats of statsMap.values()) {
    sumSquaredDiff += Math.pow(stats.total_modifications - avgModifications, 2);
  }
  const stdDev = Math.sqrt(sumSquaredDiff / statsMap.size);

  // 超过均值 + 2倍标准差的操作者标记为异常
  const threshold = avgModifications + 2 * stdDev;

  for (const stats of statsMap.values()) {
    if (stats.total_modifications > threshold && stats.total_modifications > avgModifications * 3) {
      // 检查日修改量是否超标
      let maxDailyMods = 0;
      for (const count of stats.by_date.values()) {
        if (count > maxDailyMods) maxDailyMods = count;
      }

      const exceedsDaily = maxDailyMods > maxDailyModifications;

      let score = Math.min(1.0, (stats.total_modifications - threshold) / threshold);
      if (exceedsDaily) {
        score = Math.min(1.0, score + 0.2);
      }

      results.push({
        type: 'operator_anomaly',
        description: `操作者 ${stats.operator_id} 修改频率异常: 总修改 ${stats.total_modifications} 次，远超均值 ${avgModifications.toFixed(1)} 次${exceedsDaily ? `，单日最高 ${maxDailyMods} 次` : ''}`,
        severity: calculateSeverity(score),
        score,
        operator_id: stats.operator_id,
        details: {
          operator_id: stats.operator_id,
          total_modifications: stats.total_modifications,
          ghost_write_ratio: stats.total_modifications > 0
            ? stats.ghost_write_count / stats.total_modifications
            : 0,
          exceeds_threshold: exceedsDaily,
        },
      });
    }
  }

  return results;
}

/**
 * 检测代写风险
 * 操作者修改他人病历的比例过高
 */
function detectGhostWriteRisk(
  _logs: AuditLog[],
  statsMap: Map<string, OperatorStats>,
  ghostWriteThreshold: number = DEFAULT_GHOST_WRITE_THRESHOLD
): OperatorAnomalyResult[] {
  const results: OperatorAnomalyResult[] = [];

  for (const stats of statsMap.values()) {
    if (stats.total_modifications === 0) continue;

    const ghostWriteRatio = stats.ghost_write_count / stats.total_modifications;

    if (ghostWriteRatio > ghostWriteThreshold) {
      const score = ghostWriteRatio;

      results.push({
        type: 'operator_anomaly',
        description: `操作者 ${stats.operator_id} 存在代写风险: 修改他人病历比例 ${(ghostWriteRatio * 100).toFixed(1)}% (${stats.ghost_write_count}/${stats.total_modifications}次)`,
        severity: ghostWriteRatio > 0.8 ? 'critical' : ghostWriteRatio > 0.6 ? 'high' : 'medium',
        score,
        operator_id: stats.operator_id,
        details: {
          operator_id: stats.operator_id,
          total_modifications: stats.total_modifications,
          ghost_write_ratio: ghostWriteRatio,
          exceeds_threshold: true,
        },
      });
    }
  }

  return results;
}

/**
 * 检测操作者与科室关联异常
 * 操作者主要在非所属科室进行修改
 */
function detectDeptMismatch(
  logs: AuditLog[],
  _statsMap: Map<string, OperatorStats>
): OperatorAnomalyResult[] {
  const results: OperatorAnomalyResult[] = [];

  // 统计每个操作者最常修改的科室
  interface DeptCount {
    dept: string;
    count: number;
  }

  const operatorPrimaryDept = new Map<string, DeptCount[]>();

  for (const log of logs) {
    if (!operatorPrimaryDept.has(log.operator_id)) {
      operatorPrimaryDept.set(log.operator_id, []);
    }
    const deptCounts = operatorPrimaryDept.get(log.operator_id)!;
    const existing = deptCounts.find(d => d.dept === log.record_dept);
    if (existing) {
      existing.count++;
    } else {
      deptCounts.push({ dept: log.record_dept, count: 1 });
    }
  }

  // 对每个操作者，找出其主要活跃的科室
  for (const [operatorId, deptCounts] of operatorPrimaryDept) {
    if (deptCounts.length <= 1) continue;

    // 按修改次数排序
    deptCounts.sort((a, b) => b.count - a.count);
    const primaryDept = deptCounts[0];
    const totalMods = deptCounts.reduce((sum, d) => sum + d.count, 0);

    // 如果主要科室占比低于60%，认为操作者跨科室活动异常
    const primaryRatio = primaryDept.count / totalMods;

    if (primaryRatio < 0.6 && totalMods > 10) {
      const score = 1 - primaryRatio;

      results.push({
        type: 'operator_anomaly',
        description: `操作者 ${operatorId} 在多科室活动: 主要在 ${primaryDept.dept} 科室（${(primaryRatio * 100).toFixed(1)}%），涉及 ${deptCounts.length} 个科室`,
        severity: calculateSeverity(score * 0.6), // 降低严重程度，因为跨科室不一定是问题
        score: score * 0.6,
        operator_id: operatorId,
        details: {
          operator_id: operatorId,
          total_modifications: totalMods,
          ghost_write_ratio: 0,
          exceeds_threshold: true,
        },
      });
    }
  }

  return results;
}

/**
 * 检测批量修改异常
 * 短时间内对多个不同病历进行相同字段的修改
 */
function detectBatchModification(
  logs: AuditLog[]
): OperatorAnomalyResult[] {
  const results: OperatorAnomalyResult[] = [];

  // 按操作者和字段分组
  const operatorFieldGroups = new Map<string, Map<string, AuditLog[]>>();

  for (const log of logs) {
    if (!operatorFieldGroups.has(log.operator_id)) {
      operatorFieldGroups.set(log.operator_id, new Map());
    }
    const fieldGroups = operatorFieldGroups.get(log.operator_id)!;
    if (!fieldGroups.has(log.field_name)) {
      fieldGroups.set(log.field_name, []);
    }
    fieldGroups.get(log.field_name)!.push(log);
  }

  for (const [operatorId, fieldGroups] of operatorFieldGroups) {
    for (const [fieldName, fieldLogs] of fieldGroups) {
      if (fieldLogs.length < 5) continue;

      // 检查是否存在批量修改（5分钟内修改超过5个不同病历）
      for (let i = 0; i < fieldLogs.length - 4; i++) {
        const windowLogs = fieldLogs.slice(i, i + 5);
        const timeSpan = (new Date(windowLogs[4].timestamp).getTime() -
                          new Date(windowLogs[0].timestamp).getTime()) / (1000 * 60);

        if (timeSpan <= 5) {
          const uniqueRecords = new Set(windowLogs.map(l => l.record_id)).size;

          if (uniqueRecords >= 5) {
            results.push({
              type: 'operator_anomaly',
              description: `操作者 ${operatorId} 疑似批量修改: 5分钟内对 ${uniqueRecords} 条不同病历的「${fieldName}」字段进行了修改`,
              severity: 'high',
              score: 0.7,
              operator_id: operatorId,
              field_name: fieldName,
              details: {
                operator_id: operatorId,
                total_modifications: fieldLogs.length,
                ghost_write_ratio: 0,
                exceeds_threshold: true,
              },
            });
            break; // 每个操作者每种字段只报告一次
          }
        }
      }
    }
  }

  return results;
}

/**
 * 主分析函数：检测操作者维度异常
 * @param logs 审计日志数组
 * @param maxDailyModifications 单个操作者最大日修改次数阈值
 * @param ghostWriteThreshold 代写风险阈值
 * @param verbose 是否输出详细日志
 * @returns 异常结果数组
 */
export function analyzeOperatorAnomalies(
  logs: AuditLog[],
  maxDailyModifications: number = DEFAULT_MAX_DAILY_MODIFICATIONS,
  ghostWriteThreshold: number = DEFAULT_GHOST_WRITE_THRESHOLD,
  verbose: boolean = false
): AnomalyResult[] {
  const results: AnomalyResult[] = [];

  if (logs.length === 0) {
    return results;
  }

  if (verbose) {
    console.error('[OperatorAnomalyDetector] 开始操作者维度异常检测...');
    console.error(`[OperatorAnomalyDetector] 最大日修改次数阈值: ${maxDailyModifications}`);
    console.error(`[OperatorAnomalyDetector] 代写风险阈值: ${ghostWriteThreshold}`);
  }

  // 统计操作者数据
  if (verbose) {
    console.error('[OperatorAnomalyDetector] 统计操作者修改数据...');
  }
  const statsMap = computeOperatorStats(logs);

  if (verbose) {
    console.error(`[OperatorAnomalyDetector] 共发现 ${statsMap.size} 个操作者`);
  }

  // 1. 修改频率异常
  if (verbose) {
    console.error('[OperatorAnomalyDetector] 检测修改频率异常...');
  }
  results.push(...detectHighFrequencyOperators(logs, statsMap, maxDailyModifications));

  // 2. 代写风险
  if (verbose) {
    console.error('[OperatorAnomalyDetector] 检测代写风险...');
  }
  results.push(...detectGhostWriteRisk(logs, statsMap, ghostWriteThreshold));

  // 3. 科室关联异常
  if (verbose) {
    console.error('[OperatorAnomalyDetector] 检测科室关联异常...');
  }
  results.push(...detectDeptMismatch(logs, statsMap));

  // 4. 批量修改异常
  if (verbose) {
    console.error('[OperatorAnomalyDetector] 检测批量修改异常...');
  }
  results.push(...detectBatchModification(logs));

  if (verbose) {
    console.error(`[OperatorAnomalyDetector] 操作者维度检测完成: 发现 ${results.length} 个异常`);
  }

  return results;
}

export default analyzeOperatorAnomalies;
