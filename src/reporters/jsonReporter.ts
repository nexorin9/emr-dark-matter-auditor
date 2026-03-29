/**
 * JSON 结构化结果输出器
 * 将 AnalysisReport 输出为 JSON 格式，支持文件写入和 stdout 输出
 */

import type { AnalysisReport } from '../types/audit.js';

/**
 * 将分析报告转换为格式化的 JSON 字符串
 */
export function toJSON(report: AnalysisReport): string {
  return JSON.stringify(report, null, 2);
}

/**
 * 将分析报告转换为紧凑的 JSON 字符串（无缩进）
 */
export function toJSONCompact(report: AnalysisReport): string {
  return JSON.stringify(report);
}

/**
 * 将分析报告输出到 stdout
 */
export function outputToStdout(report: AnalysisReport): void {
  process.stdout.write(toJSON(report));
  process.stdout.write('\n');
}

/**
 * 将分析报告写入 JSON 文件
 */
export async function writeJSONToFile(
  report: AnalysisReport,
  outputPath: string
): Promise<void> {
  const fs = await import('fs/promises');
  const json = toJSON(report);
  await fs.writeFile(outputPath, json, 'utf-8');
}

/**
 * 生成带元数据的增强 JSON 报告
 * 包含额外的统计信息和汇总数据
 */
export function generateEnhancedReport(report: AnalysisReport): Record<string, unknown> {
  // 计算异常类型分布
  const anomalyTypeDistribution: Record<string, number> = {
    time_anomaly: 0,
    operator_anomaly: 0,
    field_anomaly: 0,
    entropy_anomaly: 0,
  };

  // 计算严重程度分布
  const severityDistribution: Record<string, number> = {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };

  // 统计异常关联的操作者和字段
  const affectedOperators = new Set<string>();
  const affectedFields = new Set<string>();
  const affectedRecords = new Set<string>();

  for (const anomaly of report.anomalies) {
    // 统计异常类型
    if (anomaly.type in anomalyTypeDistribution) {
      anomalyTypeDistribution[anomaly.type]++;
    }

    // 统计严重程度
    if (anomaly.severity in severityDistribution) {
      severityDistribution[anomaly.severity]++;
    }

    // 收集关联的操作者、字段、病历
    if (anomaly.operator_id) affectedOperators.add(anomaly.operator_id);
    if (anomaly.field_name) affectedFields.add(anomaly.field_name);
    if (anomaly.record_id) affectedRecords.add(anomaly.record_id);
  }

  return {
    // 原始报告数据
    report: report,

    // 增强元数据
    metadata: {
      generated_at: report.generated_at,
      version: '1.0.0',
      tool: 'emr-dark-matter-auditor',
    },

    // 统计摘要
    statistics: {
      total_anomalies: report.anomalies.length,
      anomaly_type_distribution: anomalyTypeDistribution,
      severity_distribution: severityDistribution,
      affected_operators_count: affectedOperators.size,
      affected_fields_count: affectedFields.size,
      affected_records_count: affectedRecords.size,
      anomaly_rate: report.summary.total_modifications > 0
        ? (report.anomalies.length / report.summary.total_modifications)
        : 0,
    },

    // 高风险列表
    high_risk: {
      operators: report.high_risk_operators,
      fields: report.high_risk_fields,
      operators_detail: Array.from(affectedOperators),
      fields_detail: Array.from(affectedFields),
    },

    // 熵值统计摘要
    entropy_summary: {
      total_entropy_results: report.entropy_results.length,
      high_entropy_count: report.entropy_results.filter(e => e.entropy > 5.0).length,
      average_entropy: report.entropy_results.length > 0
        ? report.entropy_results.reduce((sum, e) => sum + e.entropy, 0) / report.entropy_results.length
        : 0,
    },
  };
}

/**
 * 将增强报告转换为 JSON 字符串
 */
export function toEnhancedJSON(report: AnalysisReport): string {
  return JSON.stringify(generateEnhancedReport(report), null, 2);
}

/**
 * 将增强报告写入文件
 */
export async function writeEnhancedJSONToFile(
  report: AnalysisReport,
  outputPath: string
): Promise<void> {
  const fs = await import('fs/promises');
  const json = toEnhancedJSON(report);
  await fs.writeFile(outputPath, json, 'utf-8');
}

export default {
  toJSON,
  toJSONCompact,
  outputToStdout,
  writeJSONToFile,
  generateEnhancedReport,
  toEnhancedJSON,
  writeEnhancedJSONToFile,
};