/**
 * 熵值分析器
 * 通过 Shannon 熵计算修改内容的随机性，识别异常修改模式
 */

import { AuditLog, EntropyResult } from '../types/audit.js';

/**
 * 计算字符串的 Shannon 熵值
 * 熵值越高意味着内容变化越随机，可能存在质量问题
 * @param text 输入字符串
 * @returns 熵值 (0-8 bits，UTF-8 下最高约 8)
 */
export function calculateShannonEntropy(text: string): number {
  if (!text || text.length === 0) {
    return 0;
  }

  // 统计字符频率
  const charFreq: Map<string, number> = new Map();
  for (const char of text) {
    charFreq.set(char, (charFreq.get(char) || 0) + 1);
  }

  // 计算 Shannon 熵
  const len = text.length;
  let entropy = 0;
  for (const count of charFreq.values()) {
    const p = count / len;
    if (p > 0) {
      entropy -= p * Math.log2(p);
    }
  }

  return entropy;
}

/**
 * 计算字段级别的熵值统计
 * 分析同一字段多次修改的值变化熵
 */
export function calculateFieldEntropy(logs: AuditLog[]): EntropyResult[] {
  const results: EntropyResult[] = [];

  // 按字段名分组
  const fieldLogs: Map<string, AuditLog[]> = new Map();
  for (const log of logs) {
    const fieldKey = log.field_name.toLowerCase();
    if (!fieldLogs.has(fieldKey)) {
      fieldLogs.set(fieldKey, []);
    }
    fieldLogs.get(fieldKey)!.push(log);
  }

  // 计算每个字段的熵值
  for (const [fieldName, fieldLogList] of fieldLogs) {
    if (fieldLogList.length < 2) {
      continue; // 需要至少2个样本才有意义
    }

    // 收集 before_value 和 after_value 的组合内容
    const combinedContent = fieldLogList
      .map(log => log.before_value + '|' + log.after_value)
      .join('');

    const entropy = calculateShannonEntropy(combinedContent);

    results.push({
      field_name: fieldName,
      operator_id: undefined,
      entropy,
      sample_count: fieldLogList.length,
    });
  }

  return results;
}

/**
 * 计算操作者级别的熵值统计
 * 分析同一操作者修改内容的随机性
 */
export function calculateOperatorEntropy(logs: AuditLog[]): EntropyResult[] {
  const results: EntropyResult[] = [];

  // 按操作者分组
  const operatorLogs: Map<string, AuditLog[]> = new Map();
  for (const log of logs) {
    if (!operatorLogs.has(log.operator_id)) {
      operatorLogs.set(log.operator_id, []);
    }
    operatorLogs.get(log.operator_id)!.push(log);
  }

  // 计算每个操作者的熵值
  for (const [operatorId, operatorLogList] of operatorLogs) {
    if (operatorLogList.length < 2) {
      continue;
    }

    // 收集该操作者所有修改的前后值组合
    const combinedContent = operatorLogList
      .map(log => log.before_value + '|' + log.after_value)
      .join('');

    const entropy = calculateShannonEntropy(combinedContent);

    results.push({
      field_name: '',
      operator_id: operatorId,
      entropy,
      sample_count: operatorLogList.length,
    });
  }

  return results;
}

/**
 * 检测高熵值异常
 * 高熵值可能意味着内容随机性大，存在异常修改
 */
export function detectHighEntropyAnomalies(
  logs: AuditLog[],
  threshold: number = 5.0
): EntropyResult[] {
  const results: EntropyResult[] = [];

  // 综合分析：字段级别 + 操作者级别
  const fieldResults = calculateFieldEntropy(logs);
  const operatorResults = calculateOperatorEntropy(logs);

  // 过滤高熵值
  const allResults = [...fieldResults, ...operatorResults];

  for (const result of allResults) {
    if (result.entropy > threshold) {
      results.push(result);
    }
  }

  return results;
}

/**
 * 获取异常熵值摘要
 * 汇总高熵值记录并按熵值排序
 */
export function getEntropySummary(
  logs: AuditLog[],
  topN: number = 10
): EntropyResult[] {
  const fieldResults = calculateFieldEntropy(logs);
  const operatorResults = calculateOperatorEntropy(logs);

  // 合并结果
  const allResults = [...fieldResults, ...operatorResults];

  // 按熵值降序排序
  allResults.sort((a, b) => b.entropy - a.entropy);

  return allResults.slice(0, topN);
}

/**
 * 主分析函数：执行完整的熵值分析
 * @param logs 审计日志数组
 * @param threshold 熵值异常阈值（默认5.0）
 * @param verbose 是否输出详细日志
 * @returns 熵值分析结果数组
 */
export function analyzeEntropy(
  logs: AuditLog[],
  threshold: number = 5.0,
  verbose: boolean = false
): EntropyResult[] {
  if (logs.length === 0) {
    return [];
  }

  if (verbose) {
    console.error('[EntropyAnalyzer] 开始熵值分析...');
    console.error(`[EntropyAnalyzer] 熵值异常阈值: ${threshold}`);
  }

  // 返回高熵值异常
  const results = detectHighEntropyAnomalies(logs, threshold);

  if (verbose) {
    console.error(`[EntropyAnalyzer] 熵值分析完成: 发现 ${results.length} 个高熵值异常`);
  }

  return results;
}

export default analyzeEntropy;
