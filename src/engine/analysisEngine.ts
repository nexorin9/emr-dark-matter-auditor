/**
 * 综合分析引擎
 * 整合时间、操作者、字段、熵值四个维度的异常检测结果
 * 计算综合异常分数，生成 AnalysisReport
 */

import {
  AuditLog,
  AnomalyResult,
  EntropyResult,
  AnalysisConfig,
  AnalysisSummary,
  AnalysisReport,
} from '../types/audit.js';

import { analyzeTimeAnomalies } from '../analyzers/timeAnomalyDetector.js';
import { analyzeOperatorAnomalies } from '../analyzers/operatorAnomalyDetector.js';
import { analyzeFieldAnomalies } from '../analyzers/fieldAnomalyDetector.js';
import { analyzeEntropy } from '../analyzers/entropyAnalyzer.js';

/**
 * 默认分析配置
 */
export const DEFAULT_CONFIG: AnalysisConfig = {
  threshold: 0.5,
  verbose: false,
  off_hours_start: 22,
  off_hours_end: 6,
  weekend_off: true,
  max_daily_modifications: 50,
  ghost_write_threshold: 0.3,
  entropy_threshold: 5.0,
};

/**
 * 计算分析统计摘要
 */
function computeSummary(logs: AuditLog[], config: AnalysisConfig): AnalysisSummary {
  // 获取所有唯一值
  const uniqueOperators = new Set<string>();
  const uniqueRecords = new Set<string>();
  const uniqueFields = new Set<string>();
  const timestamps: Date[] = [];

  // 统计敏感字段修改数量
  const SENSITIVE_FIELD_PATTERNS = [
    'diagnosis', 'surgery', 'death', 'allergy', 'critical',
    'medication', 'prescription', 'drug',
  ];
  let sensitiveFieldCount = 0;

  for (const log of logs) {
    uniqueOperators.add(log.operator_id);
    uniqueRecords.add(log.record_id);
    uniqueFields.add(log.field_name);
    timestamps.push(new Date(log.timestamp));

    // 检查是否为敏感字段
    const fieldLower = log.field_name.toLowerCase();
    if (SENSITIVE_FIELD_PATTERNS.some(p => fieldLower.includes(p))) {
      sensitiveFieldCount++;
    }
  }

  timestamps.sort((a, b) => a.getTime() - b.getTime());

  // 计算非工作时间修改数量
  let offHoursCount = 0;
  for (const log of logs) {
    const hour = new Date(log.timestamp).getHours();
    if (hour >= config.off_hours_start || hour < config.off_hours_end) {
      offHoursCount++;
    }
  }

  return {
    total_modifications: logs.length,
    unique_operators: uniqueOperators.size,
    unique_records: uniqueRecords.size,
    unique_fields: uniqueFields.size,
    time_range: {
      start: timestamps.length > 0 ? timestamps[0].toISOString() : '',
      end: timestamps.length > 0 ? timestamps[timestamps.length - 1].toISOString() : '',
    },
    off_hours_count: offHoursCount,
    sensitive_field_count: sensitiveFieldCount,
  };
}

/**
 * 提取高风险操作者列表
 */
function extractHighRiskOperators(
  operatorAnomalies: AnomalyResult[]
): string[] {
  const highRiskOperators = new Set<string>();

  for (const anomaly of operatorAnomalies) {
    if (anomaly.operator_id && anomaly.score >= 0.5) {
      highRiskOperators.add(anomaly.operator_id);
    }
  }

  return Array.from(highRiskOperators);
}

/**
 * 提取高风险字段列表
 */
function extractHighRiskFields(
  fieldAnomalies: AnomalyResult[],
  entropyResults: EntropyResult[]
): string[] {
  const highRiskFields = new Set<string>();

  // 从字段异常中提取
  for (const anomaly of fieldAnomalies) {
    if (anomaly.field_name && anomaly.score >= 0.5) {
      highRiskFields.add(anomaly.field_name);
    }
  }

  // 从熵值结果中提取高熵字段
  for (const result of entropyResults) {
    if (result.field_name && result.entropy > 5.0) {
      highRiskFields.add(result.field_name);
    }
  }

  return Array.from(highRiskFields);
}

/**
 * 主分析函数
 * 对审计日志进行全维度分析，生成综合报告
 */
export function analyzeAuditLogs(
  logs: AuditLog[],
  config: Partial<AnalysisConfig> = {}
): AnalysisReport {
  // 合并配置
  const fullConfig: AnalysisConfig = { ...DEFAULT_CONFIG, ...config };

  if (logs.length === 0) {
    return {
      config: fullConfig,
      summary: {
        total_modifications: 0,
        unique_operators: 0,
        unique_records: 0,
        unique_fields: 0,
        time_range: { start: '', end: '' },
        off_hours_count: 0,
        sensitive_field_count: 0,
      },
      anomalies: [],
      entropy_results: [],
      high_risk_operators: [],
      high_risk_fields: [],
      generated_at: new Date().toISOString(),
    };
  }

  if (fullConfig.verbose) {
    console.error(`[AnalysisEngine] 开始分析 ${logs.length} 条审计日志...`);
  }

  // 1. 时间维度异常检测
  if (fullConfig.verbose) {
    console.error('[AnalysisEngine] 执行时间维度异常检测...');
  }
  const timeAnomalies = analyzeTimeAnomalies(
    logs,
    fullConfig.off_hours_start,
    fullConfig.off_hours_end,
    fullConfig.verbose
  );

  // 2. 操作者维度异常检测
  if (fullConfig.verbose) {
    console.error('[AnalysisEngine] 执行操作者维度异常检测...');
  }
  const operatorAnomalies = analyzeOperatorAnomalies(
    logs,
    fullConfig.max_daily_modifications,
    fullConfig.ghost_write_threshold,
    fullConfig.verbose
  );

  // 3. 字段维度异常检测
  if (fullConfig.verbose) {
    console.error('[AnalysisEngine] 执行字段维度异常检测...');
  }
  const fieldAnomalies = analyzeFieldAnomalies(logs, fullConfig.verbose);

  // 4. 熵值分析
  if (fullConfig.verbose) {
    console.error('[AnalysisEngine] 执行熵值分析...');
  }
  const entropyResults = analyzeEntropy(logs, fullConfig.entropy_threshold, fullConfig.verbose);

  // 5. 合并所有异常结果
  const allAnomalies: AnomalyResult[] = [
    ...timeAnomalies,
    ...operatorAnomalies,
    ...fieldAnomalies,
  ];

  // 6. 根据阈值过滤异常
  const filteredAnomalies = allAnomalies.filter(a => a.score >= fullConfig.threshold);

  // 7. 计算统计摘要
  const summary = computeSummary(logs, fullConfig);

  // 8. 提取高风险列表
  const highRiskOperators = extractHighRiskOperators(operatorAnomalies);
  const highRiskFields = extractHighRiskFields(fieldAnomalies, entropyResults);

  // 9. 生成报告
  const report: AnalysisReport = {
    config: fullConfig,
    summary,
    anomalies: filteredAnomalies,
    entropy_results: entropyResults,
    high_risk_operators: highRiskOperators,
    high_risk_fields: highRiskFields,
    generated_at: new Date().toISOString(),
  };

  if (fullConfig.verbose) {
    console.error(`[AnalysisEngine] 分析完成: 发现 ${filteredAnomalies.length} 个异常 (阈值=${fullConfig.threshold})`);
    console.error(`[AnalysisEngine] 高风险操作者: ${highRiskOperators.length} 个`);
    console.error(`[AnalysisEngine] 高风险字段: ${highRiskFields.length} 个`);
  }

  return report;
}

/**
 * 获取异常类型分布统计
 */
export function getAnomalyTypeDistribution(
  anomalies: AnomalyResult[]
): Record<string, number> {
  const distribution: Record<string, number> = {
    time_anomaly: 0,
    operator_anomaly: 0,
    field_anomaly: 0,
    entropy_anomaly: 0,
  };

  for (const anomaly of anomalies) {
    if (anomaly.type in distribution) {
      distribution[anomaly.type]++;
    }
  }

  return distribution;
}

/**
 * 按严重程度统计异常数量
 */
export function getAnomalySeverityDistribution(
  anomalies: AnomalyResult[]
): Record<string, number> {
  const distribution: Record<string, number> = {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };

  for (const anomaly of anomalies) {
    if (anomaly.severity in distribution) {
      distribution[anomaly.severity]++;
    }
  }

  return distribution;
}

export default analyzeAuditLogs;
