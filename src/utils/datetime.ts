/**
 * 日期时间工具函数
 * 提供统一的时间戳处理和日期计算功能
 */

/**
 * 从时间戳中提取小时
 * @param timestamp ISO 格式时间戳字符串
 * @returns 小时 (0-23)
 *
 * @example
 * getHourFromTimestamp('2026-03-30T14:30:00')  // returns 14
 */
export function getHourFromTimestamp(timestamp: string): number {
  const date = new Date(timestamp);
  return date.getHours();
}

/**
 * 从时间戳中提取日期部分 (YYYY-MM-DD)
 * @param timestamp ISO 格式时间戳字符串
 * @returns 日期字符串
 *
 * @example
 * getDateFromTimestamp('2026-03-30T14:30:00')  // returns '2026-03-30'
 */
export function getDateFromTimestamp(timestamp: string): string {
  return timestamp.split('T')[0];
}

/**
 * 获取日期部分（YYYY-MM-DD）
 * @param timestamp ISO 格式时间戳字符串
 * @returns 日期字符串
 *
 * @example
 * getDateStr('2026-03-30T14:30:00')  // returns '2026-03-30'
 */
export function getDateStr(timestamp: string): string {
  return timestamp.split('T')[0];
}

/**
 * 计算两次修改之间的时间间隔（分钟）
 * @param t1 时间戳1
 * @param t2 时间戳2
 * @returns 时间间隔（分钟）
 *
 * @example
 * const interval = getIntervalMinutes('2026-03-30T10:00:00', '2026-03-30T10:05:00');
 * // interval = 5
 */
export function getIntervalMinutes(t1: string, t2: string): number {
  const date1 = new Date(t1).getTime();
  const date2 = new Date(t2).getTime();
  return Math.abs(date1 - date2) / (1000 * 60);
}

/**
 * 判断是否为工作时间
 * @param hour 小时 (0-23)
 * @param offHoursStart 非工作时间开始小时（默认22）
 * @param offHoursEnd 非工作时间结束小时（默认6）
 * @returns 是否为工作时间
 *
 * @example
 * isWorkingHours(14, 22, 6)   // returns true (下午2点是工作时间)
 * isWorkingHours(23, 22, 6)  // returns false (晚上11点是非工作时间)
 * isWorkingHours(3, 22, 6)   // returns false (凌晨3点是非工作时间)
 */
export function isWorkingHours(
  hour: number,
  offHoursStart: number = 22,
  offHoursEnd: number = 6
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
 * @param dateStr ISO 日期字符串 (YYYY-MM-DD)
 * @returns 是否为周末
 *
 * @example
 * isWeekend('2026-03-28')  // returns true (周六)
 * isWeekend('2026-03-30')  // returns false (周一)
 */
export function isWeekend(dateStr: string): boolean {
  const date = new Date(dateStr);
  const day = date.getDay();
  return day === 0 || day === 6; // 0 = 周日, 6 = 周六
}

export default {
  getHourFromTimestamp,
  getDateFromTimestamp,
  getDateStr,
  getIntervalMinutes,
  isWorkingHours,
  isWeekend,
};
