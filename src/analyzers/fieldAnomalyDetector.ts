/**
 * 字段维度异常检测器
 * 检测敏感字段修改频率异常、关联字段同步修改率异常等
 */

import {
  AuditLog,
  AnomalyResult,
  FieldAnomalyResult,
  AnomalySeverity,
} from '../types/audit.js';

/**
 * 敏感字段列表
 * 这些字段的修改需要重点关注
 */
const SENSITIVE_FIELDS: Record<string, { category: string; risk_level: AnomalySeverity }> = {
  // 诊断相关
  'diagnosis': { category: 'diagnosis', risk_level: 'high' },
  'main_diagnosis': { category: 'diagnosis', risk_level: 'critical' },
  'secondary_diagnosis': { category: 'diagnosis', risk_level: 'high' },
  'diagnosis_code': { category: 'diagnosis', risk_level: 'high' },
  'icd_code': { category: 'diagnosis', risk_level: 'high' },

  // 手术相关
  'surgery': { category: 'surgery', risk_level: 'critical' },
  'surgery_name': { category: 'surgery', risk_level: 'critical' },
  'surgery_code': { category: 'surgery', risk_level: 'high' },
  'operation': { category: 'surgery', risk_level: 'critical' },
  'operation_name': { category: 'surgery', risk_level: 'critical' },

  // 死亡相关
  'death': { category: 'death', risk_level: 'critical' },
  'death_date': { category: 'death', risk_level: 'critical' },
  'death_time': { category: 'death', risk_level: 'critical' },
  'death_cause': { category: 'death', risk_level: 'critical' },
  'is_dead': { category: 'death', risk_level: 'critical' },

  // 过敏史相关
  'allergy': { category: 'allergy', risk_level: 'high' },
  'allergy_history': { category: 'allergy', risk_level: 'high' },
  'allergy_type': { category: 'allergy', risk_level: 'medium' },
  'allergen': { category: 'allergy', risk_level: 'medium' },

  // 病危/病重
  'critical': { category: 'critical', risk_level: 'high' },
  'critical_level': { category: 'critical', risk_level: 'high' },
  'is_critical': { category: 'critical', risk_level: 'high' },

  // 用药相关（高风险）
  'medication': { category: 'medication', risk_level: 'medium' },
  'prescription': { category: 'medication', risk_level: 'medium' },
  'drug': { category: 'medication', risk_level: 'medium' },
  'dosage': { category: 'medication', risk_level: 'low' },
};

/**
 * 关联字段组
 * 同一事件相关的字段，当一个修改时其他应该同步修改
 */
const FIELD_GROUPS: Record<string, string[]> = {
  'diagnosis': ['diagnosis_code', 'main_diagnosis', 'secondary_diagnosis'],
  'surgery': ['surgery_code', 'surgery_name', 'operation', 'operation_name'],
  'death': ['death_date', 'death_time', 'death_cause', 'is_dead'],
  'allergy': ['allergy_history', 'allergy_type', 'allergen'],
  'medication': ['medication', 'prescription', 'drug', 'dosage'],
};

/**
 * 判断字段是否为敏感字段
 */
export function isSensitiveField(fieldName: string): boolean {
  const normalized = fieldName.toLowerCase();
  return normalized in SENSITIVE_FIELDS ||
    Object.keys(SENSITIVE_FIELDS).some(sf => normalized.includes(sf));
}

/**
 * 获取字段的风险等级
 */
export function getFieldRiskLevel(fieldName: string): AnomalySeverity {
  const normalized = fieldName.toLowerCase();
  for (const [key, value] of Object.entries(SENSITIVE_FIELDS)) {
    if (normalized.includes(key)) {
      return value.risk_level;
    }
  }
  return 'low';
}

/**
 * 获取字段所属类别
 */
export function getFieldCategory(fieldName: string): string | null {
  const normalized = fieldName.toLowerCase();
  for (const [key, value] of Object.entries(SENSITIVE_FIELDS)) {
    if (normalized.includes(key)) {
      return value.category;
    }
  }
  return null;
}

/**
 * 检测敏感字段修改频率异常
 * 如果某敏感字段的修改频率异常高，标记为异常
 */
function detectSensitiveFieldFrequencyAnomaly(
  logs: AuditLog[]
): FieldAnomalyResult[] {
  const results: FieldAnomalyResult[] = [];

  // 统计每个字段的修改次数
  const fieldModificationCount: Map<string, number> = new Map();
  const sensitiveFieldCount: Map<string, number> = new Map();

  for (const log of logs) {
    const fieldKey = log.field_name.toLowerCase();
    fieldModificationCount.set(
      fieldKey,
      (fieldModificationCount.get(fieldKey) || 0) + 1
    );

    if (isSensitiveField(log.field_name)) {
      sensitiveFieldCount.set(
        fieldKey,
        (sensitiveFieldCount.get(fieldKey) || 0) + 1
      );
    }
  }

  if (fieldModificationCount.size === 0) {
    return results;
  }

  // 计算平均修改频率
  const totalModifications = logs.length;
  const avgFrequency = totalModifications / fieldModificationCount.size;

  // 检测敏感字段修改频率异常
  for (const [fieldName, count] of sensitiveFieldCount) {
    const frequency = count / totalModifications;
    const relativeFreq = count / avgFrequency; // 相对平均频率

    // 如果敏感字段修改频率远高于平均，标记为异常
    // 例如：敏感字段修改次数超过平均值的5倍
    if (relativeFreq > 5) {
      const score = Math.min(1.0, (relativeFreq - 5) / 10 + 0.6);
      results.push({
        type: 'field_anomaly',
        description: `敏感字段 ${fieldName} 修改频率异常偏高: 修改 ${count} 次，占总修改的 ${(frequency * 100).toFixed(2)}%`,
        severity: getFieldRiskLevel(fieldName),
        score,
        field_name: fieldName,
        details: {
          field_name: fieldName,
          is_sensitive: true,
          modification_frequency: frequency,
          sync_modification_rate: 0,
        },
      });
    }
  }

  return results;
}

/**
 * 检测关联字段同步修改率
 * 同一病历的关联字段应该在相近时间内一起修改
 * 如果只改一个而不同步修改关联字段，标记为异常
 */
function detectAssociatedFieldSyncAnomaly(
  logs: AuditLog[]
): FieldAnomalyResult[] {
  const results: FieldAnomalyResult[] = [];

  // 按病历分组
  const recordLogs: Map<string, AuditLog[]> = new Map();
  for (const log of logs) {
    if (!recordLogs.has(log.record_id)) {
      recordLogs.set(log.record_id, []);
    }
    recordLogs.get(log.record_id)!.push(log);
  }

  // 对每个病历检查关联字段同步修改情况
  for (const [recordId, recordLogList] of recordLogs) {
    // 获取该病历修改的字段集合
    const modifiedFields = new Set(recordLogList.map(l => l.field_name.toLowerCase()));

    // 检查每个字段组
    for (const [groupName, groupFields] of Object.entries(FIELD_GROUPS)) {
      // 找出该组中实际被修改的字段
      const modifiedInGroup = groupFields.filter(f =>
        Array.from(modifiedFields).some(mf => mf.includes(f.toLowerCase()))
      );

      // 如果只修改了部分关联字段，标记为异常
      if (modifiedInGroup.length > 0 && modifiedInGroup.length < groupFields.length) {
        // 计算同步修改率
        const syncRate = modifiedInGroup.length / groupFields.length;

        // 同步率低于50%认为异常
        if (syncRate < 0.5) {
          const missingFields = groupFields.filter(f =>
            !Array.from(modifiedFields).some(mf => mf.includes(f.toLowerCase()))
          );

          results.push({
            type: 'field_anomaly',
            description: `病历 ${recordId} 修改了 ${groupName} 相关字段但未同步修改关联字段: 已修改 ${modifiedInGroup.join(', ')}，缺失 ${missingFields.join(', ')}`,
            severity: 'medium',
            score: 1 - syncRate,
            record_id: recordId,
            field_name: groupName,
            details: {
              field_name: groupName,
              is_sensitive: true,
              modification_frequency: 0,
              sync_modification_rate: syncRate,
            },
          });
        }
      }
    }
  }

  return results;
}

/**
 * 检测字段修改模式异常
 * 检测短时间内同一字段被反复修改的情况
 */
function detectFieldRepeatedModificationAnomaly(
  logs: AuditLog[]
): FieldAnomalyResult[] {
  const results: FieldAnomalyResult[] = [];

  // 按（操作者+病历+字段）分组，检测快速连续修改
  const keyLogs: Map<string, AuditLog[]> = new Map();
  for (const log of logs) {
    const key = `${log.operator_id}:${log.record_id}:${log.field_name}`;
    if (!keyLogs.has(key)) {
      keyLogs.set(key, []);
    }
    keyLogs.get(key)!.push(log);
  }

  const repeatedModifications: Map<string, { count: number; logs: AuditLog[] }> = new Map();

  for (const [key, keyLogList] of keyLogs) {
    if (keyLogList.length < 2) continue;

    // 按时间排序
    keyLogList.sort((a, b) =>
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    // 检测1分钟内的连续修改
    for (let i = 1; i < keyLogList.length; i++) {
      const prev = new Date(keyLogList[i - 1].timestamp).getTime();
      const curr = new Date(keyLogList[i].timestamp).getTime();
      const intervalMinutes = (curr - prev) / (1000 * 60);

      if (intervalMinutes < 1) {
        if (!repeatedModifications.has(key)) {
          repeatedModifications.set(key, { count: 0, logs: [] });
        }
        const entry = repeatedModifications.get(key)!;
        entry.count++;
        entry.logs.push(keyLogList[i]);
      }
    }
  }

  // 生成异常报告
  for (const [key, { count }] of repeatedModifications) {
    const parts = key.split(':');
    const operatorId = parts[0];
    const recordId = parts[1];
    const fieldName = parts.slice(2).join(':');

    const severity = isSensitiveField(fieldName) ? 'high' : 'medium';
    const score = Math.min(1.0, count / 10);

    results.push({
      type: 'field_anomaly',
      description: `字段 ${fieldName} 在病历 ${recordId} 中被快速连续修改 ${count} 次（操作者: ${operatorId}）`,
      severity,
      score,
      operator_id: operatorId,
      record_id: recordId,
      field_name: fieldName,
      details: {
        field_name: fieldName,
        is_sensitive: isSensitiveField(fieldName),
        modification_frequency: count,
        sync_modification_rate: 0,
      },
    });
  }

  return results;
}

/**
 * 检测字段值大幅变化异常
 * 某些字段的值不应该发生剧烈变化（如年龄、诊断编码等）
 */
function detectFieldValueChangeAnomaly(
  logs: AuditLog[]
): FieldAnomalyResult[] {
  const results: FieldAnomalyResult[] = [];

  // 查找before_value和after_value长度差异巨大的修改
  for (const log of logs) {
    const beforeLen = log.before_value.length;
    const afterLen = log.after_value.length;

    // 值长度变化超过10倍
    if (beforeLen > 0 && afterLen > 0) {
      const ratio = Math.max(beforeLen, afterLen) / Math.min(beforeLen, afterLen);
      if (ratio > 10) {
        const fieldName = log.field_name;
        results.push({
          type: 'field_anomaly',
          description: `字段 ${fieldName} 值发生剧烈变化: 长度从 ${beforeLen} 变为 ${afterLen}（比率: ${ratio.toFixed(1)}x）`,
          severity: isSensitiveField(fieldName) ? 'high' : 'medium',
          score: Math.min(1.0, (ratio - 10) / 40 + 0.5),
          record_id: log.record_id,
          field_name: fieldName,
          timestamp: log.timestamp,
          details: {
            field_name: fieldName,
            is_sensitive: isSensitiveField(fieldName),
            modification_frequency: 0,
            sync_modification_rate: 0,
          },
        });
      }
    }
  }

  return results;
}

/**
 * 主分析函数：检测字段维度异常
 * @param logs 审计日志数组
 * @param verbose 是否输出详细日志
 * @returns 异常结果数组
 */
export function analyzeFieldAnomalies(
  logs: AuditLog[],
  verbose: boolean = false
): AnomalyResult[] {
  const results: AnomalyResult[] = [];

  if (logs.length === 0) {
    return results;
  }

  if (verbose) {
    console.error('[FieldAnomalyDetector] 开始字段维度异常检测...');
  }

  // 1. 敏感字段修改频率异常
  if (verbose) {
    console.error('[FieldAnomalyDetector] 检测敏感字段修改频率异常...');
  }
  results.push(...detectSensitiveFieldFrequencyAnomaly(logs));

  // 2. 关联字段同步修改率异常
  if (verbose) {
    console.error('[FieldAnomalyDetector] 检测关联字段同步修改率异常...');
  }
  results.push(...detectAssociatedFieldSyncAnomaly(logs));

  // 3. 字段快速连续修改异常
  if (verbose) {
    console.error('[FieldAnomalyDetector] 检测字段快速连续修改异常...');
  }
  results.push(...detectFieldRepeatedModificationAnomaly(logs));

  // 4. 字段值剧烈变化异常
  if (verbose) {
    console.error('[FieldAnomalyDetector] 检测字段值剧烈变化异常...');
  }
  results.push(...detectFieldValueChangeAnomaly(logs));

  if (verbose) {
    console.error(`[FieldAnomalyDetector] 字段维度检测完成: 发现 ${results.length} 个异常`);
  }

  return results;
}

export default analyzeFieldAnomalies;
