/**
 * 病历暗物质审计器 - 核心数据类型定义
 */

/**
 * CSV 审计日志单行记录
 */
export interface AuditLog {
  /** 修改时间戳 ISO 8601 格式 */
  timestamp: string;
  /** 操作者 ID */
  operator_id: string;
  /** 病历记录 ID */
  record_id: string;
  /** 被修改的字段名 */
  field_name: string;
  /** 操作类型: create/update/delete */
  action_type: 'create' | 'update' | 'delete';
  /** 修改前的值 */
  before_value: string;
  /** 修改后的值 */
  after_value: string;
  /** 病历所属科室 */
  record_dept: string;
}

/**
 * 异常类型枚举
 */
export type AnomalyType =
  | 'time_anomaly'      // 时间维度异常
  | 'operator_anomaly'  // 操作者维度异常
  | 'field_anomaly'     // 字段维度异常
  | 'entropy_anomaly';  // 熵值异常

/**
 * 异常严重程度
 */
export type AnomalySeverity = 'low' | 'medium' | 'high' | 'critical';

/**
 * 单个异常检测结果
 */
export interface AnomalyResult {
  /** 异常类型 */
  type: AnomalyType;
  /** 异常描述 */
  description: string;
  /** 严重程度 */
  severity: AnomalySeverity;
  /** 异常分数 0-1 */
  score: number;
  /** 关联的操作者 ID（若有） */
  operator_id?: string;
  /** 关联的病历记录 ID（若有） */
  record_id?: string;
  /** 关联的字段名（若有） */
  field_name?: string;
  /** 异常发生时间（若有） */
  timestamp?: string;
  /** 异常详情数据 */
  details: Record<string, unknown>;
}

/**
 * 熵值分析结果
 */
export interface EntropyResult {
  /** 字段名 */
  field_name: string;
  /** 操作者 ID */
  operator_id?: string;
  /** Shannon 熵值 */
  entropy: number;
  /** 样本数量 */
  sample_count: number;
}

/**
 * 时间维度异常检测结果
 */
export interface TimeAnomalyResult extends AnomalyResult {
  type: 'time_anomaly';
  details: {
    /** 非工作时间修改数量 */
    off_hours_count: number;
    /** 非工作时间修改比例 */
    off_hours_ratio: number;
    /** 异常时间点 */
    timestamps: string[];
  };
}

/**
 * 操作者维度异常检测结果
 */
export interface OperatorAnomalyResult extends AnomalyResult {
  type: 'operator_anomaly';
  details: {
    /** 操作者 ID */
    operator_id: string;
    /** 操作者修改总量 */
    total_modifications: number;
    /** 代写风险比例 */
    ghost_write_ratio: number;
    /** 是否超过阈值 */
    exceeds_threshold: boolean;
  };
}

/**
 * 字段维度异常检测结果
 */
export interface FieldAnomalyResult extends AnomalyResult {
  type: 'field_anomaly';
  details: {
    /** 字段名 */
    field_name: string;
    /** 是否为敏感字段 */
    is_sensitive: boolean;
    /** 修改频率 */
    modification_frequency: number;
    /** 关联字段同步修改率 */
    sync_modification_rate: number;
  };
}

/**
 * 综合分析配置
 */
export interface AnalysisConfig {
  /** 异常检测阈值 0-1 */
  threshold: number;
  /** 是否启用详细日志 */
  verbose: boolean;
  /** 非工作时间开始（小时） */
  off_hours_start: number;
  /** 非工作时间结束（小时） */
  off_hours_end: number;
  /** 周末视为非工作时间 */
  weekend_off: boolean;
  /** 单个操作者最大日修改次数阈值 */
  max_daily_modifications: number;
  /** 代写风险阈值 */
  ghost_write_threshold: number;
  /** 熵值异常阈值 */
  entropy_threshold: number;
}

/**
 * 分析统计摘要
 */
export interface AnalysisSummary {
  /** 总修改记录数 */
  total_modifications: number;
  /** 涉及的操作者数量 */
  unique_operators: number;
  /** 涉及的病历数量 */
  unique_records: number;
  /** 涉及的字段数量 */
  unique_fields: number;
  /** 时间范围 */
  time_range: {
    start: string;
    end: string;
  };
  /** 非工作时间修改数量 */
  off_hours_count: number;
  /** 敏感字段修改数量 */
  sensitive_field_count: number;
}

/**
 * 完整分析报告
 */
export interface AnalysisReport {
  /** 分析配置 */
  config: AnalysisConfig;
  /** 分析摘要 */
  summary: AnalysisSummary;
  /** 异常检测结果列表 */
  anomalies: AnomalyResult[];
  /** 熵值分析结果 */
  entropy_results: EntropyResult[];
  /** 高风险操作者列表 */
  high_risk_operators: string[];
  /** 高风险字段列表 */
  high_risk_fields: string[];
  /** 生成的报告时间 */
  generated_at: string;
}

/**
 * CLI 命令行参数
 */
export interface CLIArgs {
  /** 输入 CSV 文件路径 */
  input?: string;
  /** 输出目录路径 */
  output?: string;
  /** 仅输出 JSON */
  json?: boolean;
  /** 仅输出报告 */
  report?: boolean;
  /** 异常检测阈值 */
  threshold?: number;
  /** 详细日志模式 */
  verbose?: boolean;
  /** 显示帮助 */
  help?: boolean;
  /** 显示版本 */
  version?: boolean;
}

/**
 * 可视化图表数据类型
 */
export interface ChartData {
  /** 热力图数据 */
  heatmap: {
    xAxis: string[];
    yAxis: string[];
    data: [number, number, number][];
  };
  /** 排名图数据 */
  ranking: {
    operators: { id: string; score: number; count: number }[];
  };
  /** 时序图数据 */
  timeline: {
    timestamps: string[];
    values: number[];
    field: string;
  };
  /** 暗物质分布数据 */
  darkMatter: {
    categories: string[];
    values: number[];
  };
}
