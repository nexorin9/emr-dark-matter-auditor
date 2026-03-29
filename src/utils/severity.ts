/**
 * 严重程度计算工具
 * 提供统一的异常分数到严重程度映射
 */

import type { AnomalySeverity } from '../types/audit.js';

/**
 * 根据异常分数计算严重程度
 * @param score 异常分数 (0-1)
 * @returns 严重程度等级
 *
 * @example
 * calculateSeverity(0.9)  // returns 'critical'
 * calculateSeverity(0.7)  // returns 'high'
 * calculateSeverity(0.5)  // returns 'medium'
 * calculateSeverity(0.2)  // returns 'low'
 */
export function calculateSeverity(score: number): AnomalySeverity {
  if (score >= 0.8) return 'critical';
  if (score >= 0.6) return 'high';
  if (score >= 0.4) return 'medium';
  return 'low';
}

export default calculateSeverity;
