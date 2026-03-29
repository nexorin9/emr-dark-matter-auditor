/**
 * 审计日志解析器
 * 将 CSV 文件解析为 AuditLog 对象数组
 */

import { parse } from 'csv-parse';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { AuditLog } from '../types/audit.js';

/**
 * 验证单行记录的必要字段
 */
function validateRecord(record: Record<string, string>): { valid: boolean; error?: string } {
  const requiredFields = ['timestamp', 'operator_id', 'record_id', 'field_name', 'action_type', 'before_value', 'after_value', 'record_dept'];

  for (const field of requiredFields) {
    if (!(field in record) || record[field] === undefined || record[field] === null) {
      return { valid: false, error: `缺少必填字段: ${field}` };
    }
  }

  // 验证 action_type
  const validActions = ['create', 'update', 'delete'];
  if (!validActions.includes(record.action_type)) {
    return { valid: false, error: `无效的 action_type: ${record.action_type}，应为 ${validActions.join('|')}` };
  }

  return { valid: true };
}

/**
 * 将 CSV 行转换为 AuditLog 对象
 */
function rowToAuditLog(row: Record<string, string>): AuditLog {
  return {
    timestamp: row.timestamp,
    operator_id: row.operator_id,
    record_id: row.record_id,
    field_name: row.field_name,
    action_type: row.action_type as 'create' | 'update' | 'delete',
    before_value: row.before_value,
    after_value: row.after_value,
    record_dept: row.record_dept,
  };
}

/**
 * 解析 CSV 文件为 AuditLog 数组
 * @param filePath CSV 文件路径
 * @returns AuditLog 数组
 */
export async function parseCSV(filePath: string): Promise<AuditLog[]> {
  // 检查文件是否存在
  try {
    await stat(filePath);
  } catch {
    throw new Error(`文件不存在: ${filePath}`);
  }

  return new Promise((resolve, reject) => {
    const records: AuditLog[] = [];
    const parser = parse({
      columns: true, // 使用第一行作为列名
      skip_empty_lines: true,
      trim: true,
      bom: true, // 处理 UTF-8 BOM
    });

    const stream = createReadStream(filePath);

    stream
      .pipe(parser)
      .on('data', (row: Record<string, string>) => {
        const validation = validateRecord(row);
        if (!validation.valid) {
          // 跳过无效行但记录警告
          console.warn(`警告: 跳过无效行 - ${validation.error}`);
          return;
        }
        records.push(rowToAuditLog(row));
      })
      .on('error', (err: Error) => {
        reject(new Error(`CSV 解析错误: ${err.message}`));
      })
      .on('end', () => {
        if (records.length === 0) {
          console.warn('警告: CSV 文件为空或所有行均无效');
        }
        resolve(records);
      });
  });
}

/**
 * 从 stdin 读取并解析 CSV 数据
 * @returns AuditLog 数组
 */
export async function parseCSVFromStdin(): Promise<AuditLog[]> {
  return new Promise((resolve, reject) => {
    const records: AuditLog[] = [];
    let data = '';

    process.stdin.setEncoding('utf8');

    process.stdin.on('data', (chunk: string) => {
      data += chunk;
    });

    process.stdin.on('end', () => {
      if (!data.trim()) {
        reject(new Error('stdin 为空'));
        return;
      }

      const parser = parse({
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
      });

      parser.on('data', (row: Record<string, string>) => {
        const validation = validateRecord(row);
        if (!validation.valid) {
          console.warn(`警告: 跳过无效行 - ${validation.error}`);
          return;
        }
        records.push(rowToAuditLog(row));
      });

      parser.on('error', (err: Error) => {
        reject(new Error(`CSV 解析错误: ${err.message}`));
      });

      parser.on('end', () => {
        resolve(records);
      });

      parser.write(data);
      parser.end();
    });

    process.stdin.on('error', (err: Error) => {
      reject(new Error(`读取 stdin 错误: ${err.message}`));
    });
  });
}

/**
 * 主解析函数，支持文件路径或 stdin
 * @param input 文件路径或 '-'(表示 stdin)
 * @returns AuditLog 数组
 */
export async function parseAuditLogs(input: string): Promise<AuditLog[]> {
  if (input === '-' || input === '/dev/stdin') {
    return parseCSVFromStdin();
  }
  return parseCSV(input);
}

/**
 * 解析 CSV 字符串内容（用于测试）
 * @param content CSV 字符串内容
 * @returns AuditLog 数组
 */
export async function parseCSVContent(content: string): Promise<AuditLog[]> {
  return new Promise((resolve, reject) => {
    const records: AuditLog[] = [];

    const parser = parse({
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
    });

    parser.on('data', (row: Record<string, string>) => {
      const validation = validateRecord(row);
      if (!validation.valid) {
        console.warn(`警告: 跳过无效行 - ${validation.error}`);
        return;
      }
      records.push(rowToAuditLog(row));
    });

    parser.on('error', (err: Error) => {
      reject(new Error(`CSV 解析错误: ${err.message}`));
    });

    parser.on('end', () => {
      resolve(records);
    });

    parser.write(content);
    parser.end();
  });
}
