/**
 * 时间维度异常检测器
 * 检测非工作时间修改、周末/节假日修改、时间间隔异常等
 */

import { AuditLog, AnomalyResult, TimeAnomalyResult, AnomalySeverity } from '../types/audit.js';

/**
 * 默认非工作时间：22:00 - 06:00
 */
const DEFAULT_OFF_HOURS_START = 22;
const DEFAULT_OFF_HOURS_END = 6;

/**
 * 中国法定节假日（2024年示例，需要时可扩展）
 * 实际应用中可从配置文件或API加载
 */
const HOLIDAYS_2024 = [
  '2024-01-01', // 元旦
  '2024-02-10', '2024-02-11', '2024-02-12', '2024-02-13', '2024-02-14', '2024-02-15', '2024-02-16', '2024-02-17', // 春节
  '2024-04-04', '2024-04-05', '2024-04-06', // 清明节
  '2024-05-01', '2024-05-02', '2024-05-03', '2024-05-04', '2024-05-05', // 劳动节
  '2024-06-10', // 端午节
  '2024-09-15', '2024-09-16', '2024-09-17', // 中秋节
  '2024-10-01', '2024-10-02', '2024-10-03', '2024-10-04', '2024-10-05', '2024-10-06', '2024-10-07', // 国庆节
];

/**
 * 判断是否为工作时间
 * @param hour 小时 (0-23)
 * @param offHoursStart 非工作时间开始
 * @param offHoursEnd 非工作时间结束
 */
export function isWorkingHours(
  hour: number,
  offHoursStart: number = DEFAULT_OFF_HOURS_START,
  offHoursEnd: number = DEFAULT_OFF_HOURS_END
): boolean {
  // 如果非工作时间跨越午夜
  if (offHoursStart > offHoursEnd) {
    return hour < offHoursEnd || hour >= offHoursStart;
  }
  // 如果非工作时间在同一天内
  return hour >= offHoursEnd && hour < offHoursStart;
}

/**
 * 判断是否为周末
 * @param dateStr ISO日期字符串
 */
export function isWeekend(dateStr: string): boolean {
  const date = new Date(dateStr);
  const day = date.getDay();
  return day === 0 || day === 6; // 0 = 周日, 6 = 周六
}

/**
 * 判断是否为节假日
 * @param dateStr ISO日期字符串 (YYYY-MM-DD)
 */
export function isHoliday(dateStr: string): boolean {
  const date = dateStr.split('T')[0]; // 取日期部分
  return HOLIDAYS_2024.includes(date);
}

/**
 * 从时间戳中提取小时
 */
function getHourFromTimestamp(timestamp: string): number {
  const date = new Date(timestamp);
  return date.getHours();
}

/**
 * 从时间戳中提取日期部分
 */
function getDateFromTimestamp(timestamp: string): string {
  return timestamp.split('T')[0];
}

/**
 * 计算两次修改之间的时间间隔（分钟）
 */
function getIntervalMinutes(t1: string, t2: string): number {
  const date1 = new Date(t1).getTime();
  const date2 = new Date(t2).getTime();
  return Math.abs(date1 - date2) / (1000 * 60);
}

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
 * 检测非工作时间修改异常
 */
function detectOffHoursAnomaly(
  logs: AuditLog[],
  offHoursStart: number = DEFAULT_OFF_HOURS_START,
  offHoursEnd: number = DEFAULT_OFF_HOURS_END
): TimeAnomalyResult[] {
  const results: TimeAnomalyResult[] = [];
  const offHoursLogs: AuditLog[] = [];

  for (const log of logs) {
    const hour = getHourFromTimestamp(log.timestamp);
    if (!isWorkingHours(hour, offHoursStart, offHoursEnd)) {
      offHoursLogs.push(log);
    }
  }

  if (offHoursLogs.length === 0) {
    return results;
  }

  const offHoursRatio = offHoursLogs.length / logs.length;

  // 根据非工作时间比例计算异常分数
  // 正常情况：非工作时间修改比例 < 5%
  // 异常情况：比例越高越异常
  let score = 0;
  if (offHoursRatio > 0.3) {
    score = 1.0;
  } else if (offHoursRatio > 0.2) {
    score = 0.8;
  } else if (offHoursRatio > 0.1) {
    score = 0.6;
  } else if (offHoursRatio > 0.05) {
    score = 0.4;
  } else if (offHoursRatio > 0.02) {
    score = 0.2;
  }

  if (score > 0) {
    results.push({
      type: 'time_anomaly',
      description: `非工作时间修改比例异常: ${(offHoursRatio * 100).toFixed(2)}% (${offHoursLogs.length}/${logs.length}条)`,
      severity: calculateSeverity(score),
      score,
      details: {
        off_hours_count: offHoursLogs.length,
        off_hours_ratio: offHoursRatio,
        timestamps: offHoursLogs.map(l => l.timestamp),
      },
    });
  }

  return results;
}

/**
 * 检测周末/节假日修改异常
 */
function detectWeekendHolidayAnomaly(logs: AuditLog[]): TimeAnomalyResult[] {
  const results: TimeAnomalyResult[] = [];
  const weekendHolidayLogs: AuditLog[] = [];

  for (const log of logs) {
    const date = getDateFromTimestamp(log.timestamp);
    if (isWeekend(date) || isHoliday(date)) {
      weekendHolidayLogs.push(log);
    }
  }

  if (weekendHolidayLogs.length === 0) {
    return results;
  }

  const ratio = weekendHolidayLogs.length / logs.length;

  // 周末/节假日修改本身不一定异常（医生可能值班）
  // 但如果比例过高（>30%）则需要关注
  let score = 0;
  if (ratio > 0.5) {
    score = 0.8;
  } else if (ratio > 0.4) {
    score = 0.6;
  } else if (ratio > 0.3) {
    score = 0.4;
  }

  if (score > 0) {
    results.push({
      type: 'time_anomaly',
      description: `周末/节假日修改比例偏高: ${(ratio * 100).toFixed(2)}% (${weekendHolidayLogs.length}/${logs.length}条)`,
      severity: calculateSeverity(score),
      score,
      details: {
        off_hours_count: weekendHolidayLogs.length,
        off_hours_ratio: ratio,
        timestamps: weekendHolidayLogs.map(l => l.timestamp),
      },
    });
  }

  return results;
}

/**
 * 检测时间间隔异常
 * - 过短：同一操作者对同一病历的修改间隔 < 1分钟（可能为误操作或快速复制）
 * - 过短：同一操作者在极短时间内修改大量病历（可能为批量操作或异常）
 * - 过长：同一病历超过30天无修改后突然修改（可能存在病历延迟问题）
 */
function detectIntervalAnomaly(logs: AuditLog[]): TimeAnomalyResult[] {
  const results: TimeAnomalyResult[] = [];

  // 按操作者和病历分组
  const grouped: Map<string, AuditLog[]> = new Map();
  for (const log of logs) {
    const key = `${log.operator_id}:${log.record_id}`;
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key)!.push(log);
  }

  // 按时间排序所有日志
  const sortedLogs = [...logs].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const tooShortIntervalLogs: AuditLog[] = [];
  const tooLongIntervalLogs: AuditLog[] = [];

  // 检测同操作者同病历的过短间隔
  for (const [, groupLogs] of grouped) {
    if (groupLogs.length < 2) continue;

    groupLogs.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    for (let i = 1; i < groupLogs.length; i++) {
      const interval = getIntervalMinutes(groupLogs[i - 1].timestamp, groupLogs[i].timestamp);
      if (interval < 1) {
        tooShortIntervalLogs.push(groupLogs[i]);
      }
    }
  }

  // 检测修改时间间隔过长（超过30天）
  for (let i = 1; i < sortedLogs.length; i++) {
    const interval = getIntervalMinutes(sortedLogs[i - 1].timestamp, sortedLogs[i].timestamp);
    const days = interval / (60 * 24);
    if (days > 30) {
      tooLongIntervalLogs.push(sortedLogs[i]);
    }
  }

  // 汇总过短间隔异常
  if (tooShortIntervalLogs.length > 0) {
    const uniqueLogs = [...new Set(tooShortIntervalLogs)];
    results.push({
      type: 'time_anomaly',
      description: `发现 ${uniqueLogs.length} 条修改间隔过短（<1分钟）的记录，可能存在快速连续修改`,
      severity: 'medium',
      score: Math.min(0.9, uniqueLogs.length / logs.length * 10),
      details: {
        off_hours_count: uniqueLogs.length,
        off_hours_ratio: uniqueLogs.length / logs.length,
        timestamps: uniqueLogs.map(l => l.timestamp),
      },
    });
  }

  // 汇总过长间隔异常
  if (tooLongIntervalLogs.length > 0) {
    const uniqueLogs = [...new Set(tooLongIntervalLogs)];
    results.push({
      type: 'time_anomaly',
      description: `发现 ${uniqueLogs.length} 条修改间隔过长（>30天）的记录，可能存在病历延迟问题`,
      severity: 'low',
      score: Math.min(0.5, uniqueLogs.length / logs.length * 5),
      details: {
        off_hours_count: uniqueLogs.length,
        off_hours_ratio: uniqueLogs.length / logs.length,
        timestamps: uniqueLogs.map(l => l.timestamp),
      },
    });
  }

  return results;
}

/**
 * 检测单个操作者的夜间修改行为
 */
function detectOperatorNightModificationAnomaly(logs: AuditLog[]): TimeAnomalyResult[] {
  const results: TimeAnomalyResult[] = [];

  // 按操作者分组
  const operatorLogs: Map<string, AuditLog[]> = new Map();
  for (const log of logs) {
    if (!operatorLogs.has(log.operator_id)) {
      operatorLogs.set(log.operator_id, []);
    }
    operatorLogs.get(log.operator_id)!.push(log);
  }

  for (const [operatorId, opLogs] of operatorLogs) {
    const nightLogs = opLogs.filter(log => {
      const hour = getHourFromTimestamp(log.timestamp);
      return hour >= 22 || hour < 4; // 深夜 22:00 - 04:00
    });

    if (nightLogs.length === 0) continue;

    const nightRatio = nightLogs.length / opLogs.length;

    // 如果某操作者夜间修改比例超过30%，标记为异常
    if (nightRatio > 0.5) {
      results.push({
        type: 'time_anomaly',
        description: `操作者 ${operatorId} 存在大量深夜修改行为: ${(nightRatio * 100).toFixed(1)}% (${nightLogs.length}/${opLogs.length}条)`,
        severity: nightRatio > 0.8 ? 'high' : 'medium',
        score: nightRatio,
        operator_id: operatorId,
        details: {
          off_hours_count: nightLogs.length,
          off_hours_ratio: nightRatio,
          timestamps: nightLogs.map(l => l.timestamp),
        },
      });
    }
  }

  return results;
}

/**
 * 主分析函数：检测时间维度异常
 * @param logs 审计日志数组
 * @param offHoursStart 非工作时间开始（默认22）
 * @param offHoursEnd 非工作时间结束（默认6）
 * @param verbose 是否输出详细日志
 * @returns 异常结果数组
 */
export function analyzeTimeAnomalies(
  logs: AuditLog[],
  offHoursStart: number = DEFAULT_OFF_HOURS_START,
  offHoursEnd: number = DEFAULT_OFF_HOURS_END,
  verbose: boolean = false
): AnomalyResult[] {
  const results: AnomalyResult[] = [];

  if (logs.length === 0) {
    return results;
  }

  if (verbose) {
    console.error('[TimeAnomalyDetector] 开始时间维度异常检测...');
    console.error(`[TimeAnomalyDetector] 非工作时间设置: ${offHoursStart}:00 - ${offHoursEnd}:00`);
  }

  // 1. 非工作时间修改异常
  if (verbose) {
    console.error('[TimeAnomalyDetector] 检测非工作时间修改异常...');
  }
  results.push(...detectOffHoursAnomaly(logs, offHoursStart, offHoursEnd));

  // 2. 周末/节假日修改异常
  if (verbose) {
    console.error('[TimeAnomalyDetector] 检测周末/节假日修改异常...');
  }
  results.push(...detectWeekendHolidayAnomaly(logs));

  // 3. 时间间隔异常
  if (verbose) {
    console.error('[TimeAnomalyDetector] 检测修改时间间隔异常...');
  }
  results.push(...detectIntervalAnomaly(logs));

  // 4. 单个操作者夜间修改异常
  if (verbose) {
    console.error('[TimeAnomalyDetector] 检测单个操作者夜间修改异常...');
  }
  results.push(...detectOperatorNightModificationAnomaly(logs));

  if (verbose) {
    console.error(`[TimeAnomalyDetector] 时间维度检测完成: 发现 ${results.length} 个异常`);
  }

  return results;
}

export default analyzeTimeAnomalies;