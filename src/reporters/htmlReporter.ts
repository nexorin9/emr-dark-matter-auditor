/**
 * ECharts HTML 可视化报告生成器
 * 生成包含热力图、排名图、时序图、暗物质分布图的交互式 HTML 报告
 */

// echarts is loaded via CDN in the generated HTML, so we declare it as global for TypeScript
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const echarts: any;

import type { AnalysisReport, AuditLog, AnomalyResult } from '../types/audit.js';

/**
 * 生成热力图数据（时间×科室修改频率）
 */
function generateHeatmapData(logs: AuditLog[]): { xAxis: string[]; yAxis: string[]; data: [number, number, number][] } {
  // 按小时和科室分组统计
  const hourDeptCounts = new Map<string, Map<number, number>>();

  for (const log of logs) {
    const date = new Date(log.timestamp);
    const hour = date.getHours();
    const dept = log.record_dept || '未知';

    if (!hourDeptCounts.has(dept)) {
      hourDeptCounts.set(dept, new Map());
    }
    const hourMap = hourDeptCounts.get(dept)!;
    hourMap.set(hour, (hourMap.get(hour) || 0) + 1);
  }

  // 构建 x 轴（小时 0-23）
  const hours: string[] = [];
  for (let i = 0; i < 24; i++) {
    hours.push(`${i.toString().padStart(2, '0')}:00`);
  }

  // 构建 y 轴（科室）
  const depts = Array.from(hourDeptCounts.keys()).sort();

  // 构建热力图数据
  const data: [number, number, number][] = [];
  for (let d = 0; d < depts.length; d++) {
    const dept = depts[d];
    const hourMap = hourDeptCounts.get(dept)!;
    for (let h = 0; h < 24; h++) {
      const count = hourMap.get(h) || 0;
      data.push([h, d, count]);
    }
  }

  return { xAxis: hours, yAxis: depts, data };
}

/**
 * 生成异常修改者排名数据
 */
function generateOperatorRankingData(anomalies: AnomalyResult[]): { operators: { id: string; score: number; count: number }[] } {
  const operatorScores = new Map<string, { totalScore: number; anomalyCount: number }>();

  for (const anomaly of anomalies) {
    if (anomaly.operator_id) {
      const existing = operatorScores.get(anomaly.operator_id) || { totalScore: 0, anomalyCount: 0 };
      existing.totalScore += anomaly.score;
      existing.anomalyCount += 1;
      operatorScores.set(anomaly.operator_id, existing);
    }
  }

  const operators = Array.from(operatorScores.entries())
    .map(([id, { totalScore, anomalyCount }]) => ({
      id,
      score: Math.min(1, totalScore / Math.max(1, anomalyCount)),
      count: anomalyCount,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 15);

  return { operators };
}

/**
 * 生成敏感字段修改时序数据
 */
function generateSensitiveFieldTimeline(logs: AuditLog[]): { timestamps: string[]; values: number[]; categories: string[] } {
  const SENSITIVE_PATTERNS = ['diagnosis', 'surgery', 'death', 'allergy', 'critical', 'medication', 'prescription', 'drug'];

  // 按日期统计敏感字段修改数量
  const dateSensitiveCounts = new Map<string, number>();

  for (const log of logs) {
    const fieldLower = log.field_name.toLowerCase();
    const isSensitive = SENSITIVE_PATTERNS.some(p => fieldLower.includes(p));
    if (isSensitive) {
      const date = log.timestamp.split('T')[0];
      dateSensitiveCounts.set(date, (dateSensitiveCounts.get(date) || 0) + 1);
    }
  }

  // 排序日期
  const sortedDates = Array.from(dateSensitiveCounts.keys()).sort();
  const timestamps = sortedDates;
  const values = sortedDates.map(d => dateSensitiveCounts.get(d) || 0);

  return { timestamps, values, categories: sortedDates };
}

/**
 * 生成暗物质分布数据（按异常类型分布）
 */
function generateDarkMatterDistribution(anomalies: AnomalyResult[]): { categories: string[]; values: number[] } {
  const typeCounts: Record<string, number> = {
    time_anomaly: 0,
    operator_anomaly: 0,
    field_anomaly: 0,
    entropy_anomaly: 0,
  };

  for (const anomaly of anomalies) {
    if (anomaly.type in typeCounts) {
      typeCounts[anomaly.type]++;
    }
  }

  const typeNames: Record<string, string> = {
    time_anomaly: '时间异常',
    operator_anomaly: '操作者异常',
    field_anomaly: '字段异常',
    entropy_anomaly: '熵值异常',
  };

  const categories = Object.keys(typeCounts).map(k => typeNames[k] || k);
  const values = Object.values(typeCounts);

  return { categories, values };
}

/**
 * 生成异常严重程度分布
 */
function generateSeverityDistribution(anomalies: AnomalyResult[]): { categories: string[]; values: number[] } {
  const severityCounts: Record<string, number> = {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };

  for (const anomaly of anomalies) {
    if (anomaly.severity in severityCounts) {
      severityCounts[anomaly.severity]++;
    }
  }

  const severityNames: Record<string, string> = {
    low: '低风险',
    medium: '中风险',
    high: '高风险',
    critical: '严重',
  };

  const categories = Object.keys(severityCounts).map(k => severityNames[k] || k);
  const values = Object.values(severityCounts);

  return { categories, values };
}

/**
 * 从日志数据中提取所有科室
 */
function extractDepartments(logs: AuditLog[]): string[] {
  const depts = new Set<string>();
  for (const log of logs) {
    if (log.record_dept) {
      depts.add(log.record_dept);
    }
  }
  return Array.from(depts).sort();
}

/**
 * 从日志数据中提取时间范围
 */
function extractTimeRange(logs: AuditLog[]): { min: string; max: string } {
  if (logs.length === 0) {
    const now = new Date().toISOString().split('T')[0];
    return { min: now, max: now };
  }
  const timestamps = logs.map(l => l.timestamp).sort();
  return {
    min: timestamps[0].split('T')[0],
    max: timestamps[timestamps.length - 1].split('T')[0],
  };
}

/**
 * 生成修改内容长度变化分布（暗物质的一种可视化）
 */
function generateValueLengthDistribution(logs: AuditLog[]): { categories: string[]; beforeValues: number[]; afterValues: number[] } {
  const bins = ['0', '1-10', '11-50', '51-100', '101-500', '500+'];
  const beforeCounts = new Array(bins.length).fill(0);
  const afterCounts = new Array(bins.length).fill(0);

  for (const log of logs) {
    const beforeLen = log.before_value.length;
    const afterLen = log.after_value.length;

    const beforeBin = beforeLen === 0 ? 0 : beforeLen <= 10 ? 1 : beforeLen <= 50 ? 2 : beforeLen <= 100 ? 3 : beforeLen <= 500 ? 4 : 5;
    const afterBin = afterLen === 0 ? 0 : afterLen <= 10 ? 1 : afterLen <= 50 ? 2 : afterLen <= 100 ? 3 : afterLen <= 500 ? 4 : 5;

    beforeCounts[beforeBin]++;
    afterCounts[afterBin]++;
  }

  return { categories: bins, beforeValues: beforeCounts, afterValues: afterCounts };
}

/**
 * 生成完整 HTML 报告
 */
export function generateHtmlReport(report: AnalysisReport, logs: AuditLog[]): string {
  const departments = extractDepartments(logs);
  const timeRange = extractTimeRange(logs);
  const heatmapData = generateHeatmapData(logs);
  const operatorRankingData = generateOperatorRankingData(report.anomalies);
  const sensitiveTimelineData = generateSensitiveFieldTimeline(logs);
  const darkMatterData = generateDarkMatterDistribution(report.anomalies);
  const severityData = generateSeverityDistribution(report.anomalies);
  const valueLengthData = generateValueLengthDistribution(logs);

  const summary = report.summary;
  const anomalyCount = report.anomalies.length;
  const highRiskCount = report.anomalies.filter(a => a.severity === 'high' || a.severity === 'critical').length;

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>病历暗物质审计报告</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: #0a0e27;
      color: #fff;
      min-height: 100vh;
    }
    .container {
      max-width: 1400px;
      margin: 0 auto;
      padding: 20px;
    }
    .header {
      text-align: center;
      padding: 30px 0;
      border-bottom: 1px solid rgba(255,255,255,0.1);
      margin-bottom: 20px;
    }
    .header h1 {
      font-size: 32px;
      font-weight: 600;
      background: linear-gradient(135deg, #00d4ff, #7c3aed);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      margin-bottom: 10px;
    }
    .header .subtitle {
      color: rgba(255,255,255,0.6);
      font-size: 14px;
    }
    /* 筛选器区域 */
    .filter-section {
      background: linear-gradient(135deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 100%);
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 24px;
      border: 1px solid rgba(255,255,255,0.08);
    }
    .filter-row {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      align-items: flex-end;
    }
    .filter-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .filter-group label {
      font-size: 12px;
      color: rgba(255,255,255,0.6);
      font-weight: 500;
    }
    .filter-group select,
    .filter-group input {
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.15);
      border-radius: 8px;
      padding: 10px 14px;
      color: #fff;
      font-size: 14px;
      min-width: 160px;
      outline: none;
      transition: border-color 0.2s, box-shadow 0.2s;
    }
    .filter-group select:focus,
    .filter-group input:focus {
      border-color: #00d4ff;
      box-shadow: 0 0 0 3px rgba(0,212,255,0.15);
    }
    .filter-group input[type="date"] {
      min-width: 140px;
    }
    .filter-group select option {
      background: #1a1f4e;
      color: #fff;
    }
    .filter-actions {
      display: flex;
      gap: 10px;
      align-items: center;
    }
    .btn {
      padding: 10px 18px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      border: none;
      transition: all 0.2s;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-primary {
      background: linear-gradient(135deg, #00d4ff, #0099cc);
      color: #0a0e27;
    }
    .btn-primary:hover {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(0,212,255,0.3);
    }
    .btn-secondary {
      background: rgba(255,255,255,0.1);
      color: #fff;
      border: 1px solid rgba(255,255,255,0.15);
    }
    .btn-secondary:hover {
      background: rgba(255,255,255,0.15);
    }
    .btn-export {
      background: linear-gradient(135deg, #7c3aed, #5b21b6);
      color: #fff;
    }
    .btn-export:hover {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(124,58,237,0.3);
    }
    .filter-stats {
      font-size: 13px;
      color: rgba(255,255,255,0.5);
      margin-left: auto;
    }
    .filter-stats strong {
      color: #00d4ff;
    }
    /* 统计卡片网格 */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .stat-card {
      background: linear-gradient(135deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.05) 100%);
      border-radius: 12px;
      padding: 20px;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .stat-card .label {
      color: rgba(255,255,255,0.6);
      font-size: 13px;
      margin-bottom: 6px;
    }
    .stat-card .value {
      font-size: 28px;
      font-weight: 600;
      color: #00d4ff;
    }
    .stat-card .sub {
      color: rgba(255,255,255,0.4);
      font-size: 11px;
      margin-top: 4px;
    }
    .stat-card.alert .value { color: #ff6b6b; }
    .stat-card.warning .value { color: #feca57; }
    /* 图表网格 */
    .chart-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
      margin-bottom: 24px;
    }
    .chart-grid.full-width { grid-template-columns: 1fr; }
    .chart-card {
      background: linear-gradient(135deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.05) 100%);
      border-radius: 12px;
      padding: 16px;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .chart-card h3 {
      font-size: 14px;
      font-weight: 500;
      margin-bottom: 12px;
      color: rgba(255,255,255,0.9);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .chart-card h3 .icon {
      font-size: 16px;
    }
    .chart { width: 100%; height: 300px; }
    .chart.full { height: 350px; }
    /* 异常列表 */
    .anomaly-list {
      background: linear-gradient(135deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.05) 100%);
      border-radius: 12px;
      padding: 20px;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .anomaly-list-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
    }
    .anomaly-list h3 {
      font-size: 14px;
      font-weight: 500;
    }
    .anomaly-table {
      width: 100%;
      border-collapse: collapse;
    }
    .anomaly-table th,
    .anomaly-table td {
      text-align: left;
      padding: 10px 12px;
      font-size: 13px;
      border-bottom: 1px solid rgba(255,255,255,0.06);
    }
    .anomaly-table th {
      color: rgba(255,255,255,0.5);
      font-weight: 500;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .anomaly-table tr:hover td {
      background: rgba(255,255,255,0.03);
    }
    .anomaly-table .severity-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      display: inline-block;
    }
    .anomaly-table .severity-dot.critical { background: #ff4757; box-shadow: 0 0 6px #ff4757; }
    .anomaly-table .severity-dot.high { background: #ff6b6b; }
    .anomaly-table .severity-dot.medium { background: #feca57; }
    .anomaly-table .severity-dot.low { background: #26de81; }
    .severity-badge {
      font-size: 11px;
      padding: 3px 8px;
      border-radius: 4px;
      font-weight: 500;
    }
    .severity-badge.critical { background: rgba(255,71,87,0.2); color: #ff4757; }
    .severity-badge.high { background: rgba(255,107,107,0.2); color: #ff6b6b; }
    .severity-badge.medium { background: rgba(254,202,87,0.2); color: #feca57; }
    .severity-badge.low { background: rgba(38,222,129,0.2); color: #26de81; }
    .score-bar {
      width: 60px;
      height: 6px;
      background: rgba(255,255,255,0.1);
      border-radius: 3px;
      overflow: hidden;
      display: inline-block;
      vertical-align: middle;
      margin-right: 8px;
    }
    .score-bar-fill {
      height: 100%;
      border-radius: 3px;
      background: linear-gradient(90deg, #00d4ff, #7c3aed);
    }
    /* 分页 */
    .pagination {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid rgba(255,255,255,0.06);
    }
    .pagination button {
      padding: 8px 14px;
      background: rgba(255,255,255,0.08);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 6px;
      color: rgba(255,255,255,0.7);
      font-size: 13px;
      cursor: pointer;
      transition: all 0.2s;
    }
    .pagination button:hover:not(:disabled) {
      background: rgba(255,255,255,0.12);
      color: #fff;
    }
    .pagination button:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .pagination .page-info {
      font-size: 13px;
      color: rgba(255,255,255,0.5);
      padding: 0 12px;
    }
    /* 页脚 */
    .footer {
      text-align: center;
      padding: 24px 0;
      color: rgba(255,255,255,0.4);
      font-size: 12px;
      border-top: 1px solid rgba(255,255,255,0.1);
      margin-top: 24px;
    }
    /* 空状态 */
    .empty-state {
      text-align: center;
      padding: 40px 20px;
      color: rgba(255,255,255,0.4);
    }
    .empty-state .icon {
      font-size: 48px;
      margin-bottom: 12px;
    }
    /* 隐藏类 */
    .hidden { display: none !important; }
    /* 响应式 */
    @media (max-width: 768px) {
      .chart-grid { grid-template-columns: 1fr; }
      .filter-row { flex-direction: column; align-items: stretch; }
      .filter-group select, .filter-group input { min-width: 100%; }
      .filter-stats { margin-left: 0; margin-top: 10px; }
      .anomaly-table { font-size: 12px; }
      .anomaly-table th, .anomaly-table td { padding: 8px 6px; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>病历暗物质审计报告</h1>
      <div class="subtitle">生成时间: ${new Date(report.generated_at).toLocaleString('zh-CN')}</div>
    </div>

    <!-- 筛选器区域 -->
    <div class="filter-section">
      <div class="filter-row">
        <div class="filter-group">
          <label>科室筛选</label>
          <select id="deptFilter">
            <option value="">全部科室</option>
            ${departments.map(d => `<option value="${d}">${d}</option>`).join('')}
          </select>
        </div>
        <div class="filter-group">
          <label>开始日期</label>
          <input type="date" id="startDate" value="${timeRange.min}" min="${timeRange.min}" max="${timeRange.max}">
        </div>
        <div class="filter-group">
          <label>结束日期</label>
          <input type="date" id="endDate" value="${timeRange.max}" min="${timeRange.min}" max="${timeRange.max}">
        </div>
        <div class="filter-group">
          <label>严重程度</label>
          <select id="severityFilter">
            <option value="">全部</option>
            <option value="critical">严重</option>
            <option value="high">高风险</option>
            <option value="medium">中风险</option>
            <option value="low">低风险</option>
          </select>
        </div>
        <div class="filter-actions">
          <button class="btn btn-primary" id="applyFilter">应用筛选</button>
          <button class="btn btn-secondary" id="resetFilter">重置</button>
          <button class="btn btn-export" id="exportCsv">导出异常CSV</button>
        </div>
        <div class="filter-stats">
          当前显示: <strong id="filteredCount">${anomalyCount}</strong> / ${anomalyCount} 条异常
        </div>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="label">总修改记录</div>
        <div class="value">${summary.total_modifications.toLocaleString()}</div>
        <div class="sub">涉及 ${summary.unique_operators} 名操作者，${summary.unique_records} 条病历</div>
      </div>
      <div class="stat-card alert">
        <div class="label">检测到异常</div>
        <div class="value" id="statAnomalyCount">${anomalyCount}</div>
        <div class="sub">高风险异常 ${highRiskCount} 个</div>
      </div>
      <div class="stat-card warning">
        <div class="label">非工作时间修改</div>
        <div class="value">${summary.off_hours_count}</div>
        <div class="sub">占总修改 ${((summary.off_hours_count / summary.total_modifications) * 100).toFixed(1)}%</div>
      </div>
      <div class="stat-card">
        <div class="label">敏感字段修改</div>
        <div class="value">${summary.sensitive_field_count}</div>
        <div class="sub">涉及 ${summary.unique_fields} 个字段</div>
      </div>
    </div>

    <div class="chart-grid">
      <div class="chart-card">
        <h3>修改行为热力图（时间 × 科室）</h3>
        <div id="heatmap" class="chart"></div>
      </div>
      <div class="chart-card">
        <h3>异常修改者排名 TOP 15</h3>
        <div id="operatorRanking" class="chart"></div>
      </div>
    </div>

    <div class="chart-grid">
      <div class="chart-card">
        <h3>敏感字段修改时序</h3>
        <div id="sensitiveTimeline" class="chart"></div>
      </div>
      <div class="chart-card">
        <h3>暗物质分布（异常类型）</h3>
        <div id="darkMatterPie" class="chart"></div>
      </div>
    </div>

    <div class="chart-grid">
      <div class="chart-card">
        <h3>异常严重程度分布</h3>
        <div id="severityChart" class="chart"></div>
      </div>
      <div class="chart-card">
        <h3>修改内容长度变化分布</h3>
        <div id="valueLengthChart" class="chart"></div>
      </div>
    </div>

    <div class="chart-grid full-width">
      <div class="chart-card">
        <h3>修改值长度变化对比（暗物质检测）</h3>
        <div id="valueLengthCompare" class="chart full"></div>
      </div>
    </div>

    <div class="anomaly-list" id="anomalyListSection">
      <div class="anomaly-list-header">
        <h3>异常详情列表</h3>
      </div>
      <div id="anomalyTableContainer">
        <table class="anomaly-table" id="anomalyTable">
          <thead>
            <tr>
              <th>严重程度</th>
              <th>异常类型</th>
              <th>操作者</th>
              <th>病历ID</th>
              <th>字段</th>
              <th>描述</th>
              <th>异常分数</th>
            </tr>
          </thead>
          <tbody id="anomalyTableBody">
          </tbody>
        </table>
      </div>
      <div id="emptyState" class="empty-state hidden">
        <div class="icon">🔍</div>
        <div>暂无符合条件的异常记录</div>
      </div>
      <div class="pagination" id="pagination">
        <button id="prevPage" disabled>上一页</button>
        <span class="page-info" id="pageInfo">第 1 / 1 页</span>
        <button id="nextPage" disabled>下一页</button>
      </div>
    </div>

    <div class="footer">
      病历暗物质审计器 EMR Dark Matter Auditor v1.0.0<br>
      基于多维度异常检测算法生成
    </div>
  </div>

  <script>
    // 原始数据（用于筛选）
    const allAnomalies = ${JSON.stringify(report.anomalies)};
    const allLogs = ${JSON.stringify(logs)};
    const pageSize = 20;
    let currentPage = 1;
    let filteredAnomalies = [...allAnomalies];

    // 注册 ECharts 主题
    echarts.registerTheme('dark', {
      backgroundColor: 'transparent',
      textStyle: { color: 'rgba(255,255,255,0.7)' },
    });

    // 热力图：修改行为热力图（时间 × 科室）
    const heatmapChart = echarts.init(document.getElementById('heatmap'), 'dark');
    heatmapChart.setOption({
      tooltip: {
        position: 'top',
        formatter: (p) => \`\${p.data[0]}点 • \${p.data[1]}: \${p.data[2]}次修改\`
      },
      grid: { left: '15%', top: 10, right: 10, bottom: '20%' },
      xAxis: {
        type: 'category',
        data: ${JSON.stringify(heatmapData.xAxis)},
        splitArea: { show: true },
        axisLabel: { interval: 2, fontSize: 10 },
      },
      yAxis: {
        type: 'category',
        data: ${JSON.stringify(heatmapData.yAxis)},
        splitArea: { show: true },
        axisLabel: { fontSize: 10 },
      },
      visualMap: {
        min: 0,
        max: Math.max(...${JSON.stringify(heatmapData.data)}.map(d => d[2]), 1),
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: '0%',
        inRange: { color: ['#0a0e27', '#1a1f4e', '#2d3b8c', '#5c6bc0', '#00d4ff', '#7c3aed'] },
      },
      series: [{
        type: 'heatmap',
        data: ${JSON.stringify(heatmapData.data)},
        label: { show: false },
        emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0, 212, 255, 0.5)' } },
        itemStyle: { borderRadius: 2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
      }],
    });

    // 异常修改者排名
    const rankingChart = echarts.init(document.getElementById('operatorRanking'), 'dark');
    rankingChart.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: '3%', right: '4%', top: '3%', bottom: '3%', containLabel: true },
      xAxis: { type: 'value', axisLabel: { fontSize: 10 } },
      yAxis: {
        type: 'category',
        data: ${JSON.stringify(operatorRankingData.operators.map(o => o.id))}.reverse(),
        axisLabel: { fontSize: 10 },
      },
      series: [{
        type: 'bar',
        data: ${JSON.stringify(operatorRankingData.operators.map(o => o.score))}.reverse(),
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
            { offset: 0, color: '#ff6b6b' },
            { offset: 1, color: '#00d4ff' }
          ]),
          borderRadius: [0, 4, 4, 0],
        },
        barWidth: '60%',
        label: { show: true, position: 'right', fontSize: 10, formatter: (p) => p.value.toFixed(2) },
      }],
    });

    // 敏感字段修改时序
    const timelineChart = echarts.init(document.getElementById('sensitiveTimeline'), 'dark');
    timelineChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: '3%', right: '4%', top: '10%', bottom: '15%', containLabel: true },
      xAxis: {
        type: 'category',
        data: ${JSON.stringify(sensitiveTimelineData.timestamps)},
        axisLabel: { rotate: 45, fontSize: 9, interval: Math.max(0, Math.floor(sensitiveTimelineData.timestamps.length / 10) - 1) },
      },
      yAxis: { type: 'value', axisLabel: { fontSize: 10 } },
      series: [{
        type: 'line',
        data: ${JSON.stringify(sensitiveTimelineData.values)},
        smooth: true,
        lineStyle: { width: 2, color: '#ff6b6b' },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(255,107,107,0.5)' },
            { offset: 1, color: 'rgba(255,107,107,0)' }
          ])
        },
        itemStyle: { color: '#ff6b6b' },
        label: { show: false },
      }],
    });

    // 暗物质分布饼图
    const pieChart = echarts.init(document.getElementById('darkMatterPie'), 'dark');
    pieChart.setOption({
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      legend: { orient: 'vertical', right: '5%', top: 'center', textStyle: { color: 'rgba(255,255,255,0.7)', fontSize: 11 } },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['35%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: { borderRadius: 8, borderColor: '#0a0e27', borderWidth: 2 },
        label: { show: false },
        emphasis: {
          label: { show: true, fontSize: 14, fontWeight: 'bold' }
        },
        data: ${JSON.stringify(darkMatterData.categories.map((c, i) => ({ name: c, value: darkMatterData.values[i] })))},
        color: ['#ff6b6b', '#feca57', '#00d4ff', '#7c3aed'],
      }],
    });

    // 严重程度分布
    const severityChart = echarts.init(document.getElementById('severityChart'), 'dark');
    severityChart.setOption({
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      legend: { orient: 'vertical', right: '5%', top: 'center', textStyle: { color: 'rgba(255,255,255,0.7)', fontSize: 11 } },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['35%', '50%'],
        roseType: 'radius',
        itemStyle: { borderRadius: 8, borderColor: '#0a0e27', borderWidth: 2 },
        label: { show: false },
        data: ${JSON.stringify(severityData.categories.map((c, i) => ({ name: c, value: severityData.values[i] })))},
        color: ['#26de81', '#feca57', '#ff6b6b', '#ff4757'],
      }],
    });

    // 修改内容长度分布
    const valueLengthChart = echarts.init(document.getElementById('valueLengthChart'), 'dark');
    valueLengthChart.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: '3%', right: '4%', top: '10%', bottom: '15%', containLabel: true },
      xAxis: {
        type: 'category',
        data: ${JSON.stringify(valueLengthData.categories)},
        axisLabel: { fontSize: 10 },
      },
      yAxis: { type: 'value', axisLabel: { fontSize: 10 } },
      series: [{
        type: 'bar',
        data: ${JSON.stringify(valueLengthData.beforeValues.map((v) => ({ value: v, itemStyle: { color: 'rgba(0,212,255,0.7)' } })))},
        barWidth: '35%',
        label: { show: true, position: 'top', fontSize: 9 },
      }],
    });

    // 修改值长度变化对比
    const valueCompareChart = echarts.init(document.getElementById('valueLengthCompare'), 'dark');
    valueCompareChart.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { data: ['修改前', '修改后'], textStyle: { color: 'rgba(255,255,255,0.7)', fontSize: 12 }, top: '5%' },
      grid: { left: '3%', right: '4%', top: '20%', bottom: '15%', containLabel: true },
      xAxis: {
        type: 'category',
        data: ${JSON.stringify(valueLengthData.categories)},
        axisLabel: { fontSize: 11 },
      },
      yAxis: { type: 'value', axisLabel: { fontSize: 11 } },
      series: [
        {
          name: '修改前',
          type: 'bar',
          data: ${JSON.stringify(valueLengthData.beforeValues)},
          itemStyle: { color: 'rgba(0,212,255,0.8)', borderRadius: [4, 4, 0, 0] },
          barWidth: '35%',
        },
        {
          name: '修改后',
          type: 'bar',
          data: ${JSON.stringify(valueLengthData.afterValues)},
          itemStyle: { color: 'rgba(124,58,237,0.8)', borderRadius: [4, 4, 0, 0] },
          barWidth: '35%',
        }
      ],
    });

    // 响应式调整
    window.addEventListener('resize', () => {
      heatmapChart.resize();
      rankingChart.resize();
      timelineChart.resize();
      pieChart.resize();
      severityChart.resize();
      valueLengthChart.resize();
      valueCompareChart.resize();
    });

    // ========== 筛选、分页、导出功能 ==========

    // 类型名称映射
    const typeNames = {
      time_anomaly: '时间异常',
      operator_anomaly: '操作者异常',
      field_anomaly: '字段异常',
      entropy_anomaly: '熵值异常',
    };

    // 渲染异常表格
    function renderAnomalyTable(page) {
      const tbody = document.getElementById('anomalyTableBody');
      const emptyState = document.getElementById('emptyState');
      const tableContainer = document.getElementById('anomalyTableContainer');
      const pagination = document.getElementById('pagination');
      const filteredCount = document.getElementById('filteredCount');
      const statAnomalyCount = document.getElementById('statAnomalyCount');
      const pageInfo = document.getElementById('pageInfo');
      const prevBtn = document.getElementById('prevPage');
      const nextBtn = document.getElementById('nextPage');

      if (filteredAnomalies.length === 0) {
        tableContainer.classList.add('hidden');
        emptyState.classList.remove('hidden');
        pagination.classList.add('hidden');
        filteredCount.textContent = '0';
        statAnomalyCount.textContent = '0';
        return;
      }

      tableContainer.classList.remove('hidden');
      emptyState.classList.add('hidden');
      pagination.classList.remove('hidden');

      const totalPages = Math.ceil(filteredAnomalies.length / pageSize);
      const start = (page - 1) * pageSize;
      const end = start + pageSize;
      const pageData = filteredAnomalies.slice(start, end);

      filteredCount.textContent = filteredAnomalies.length;
      statAnomalyCount.textContent = filteredAnomalies.length;
      pageInfo.textContent = \`第 \${page} / \${totalPages} 页\`;

      prevBtn.disabled = page <= 1;
      nextBtn.disabled = page >= totalPages;

      tbody.innerHTML = pageData.map(a => \`
        <tr>
          <td><span class="severity-dot \${a.severity}"></span> <span class="severity-badge \${a.severity}">\${a.severity === 'critical' ? '严重' : a.severity === 'high' ? '高' : a.severity === 'medium' ? '中' : '低'}</span></td>
          <td>\${typeNames[a.type] || a.type}</td>
          <td>\${a.operator_id || '-'}</td>
          <td>\${a.record_id || '-'}</td>
          <td>\${a.field_name || '-'}</td>
          <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="\${a.description}">\${a.description}</td>
          <td>
            <div class="score-bar"><div class="score-bar-fill" style="width: \${(a.score * 100).toFixed(0)}%"></div></div>
            \${(a.score * 100).toFixed(0)}%
          </td>
        </tr>
      \`).join('');
    }

    // 应用筛选
    function applyFilter() {
      const deptFilter = document.getElementById('deptFilter').value;
      const startDate = document.getElementById('startDate').value;
      const endDate = document.getElementById('endDate').value;
      const severityFilter = document.getElementById('severityFilter').value;

      filteredAnomalies = allAnomalies.filter(a => {
        // 科室筛选（通过关联的日志记录筛选）
        if (deptFilter) {
          const hasDeptMatch = allLogs.some(log =>
            log.record_dept === deptFilter &&
            (a.record_id ? log.record_id === a.record_id : true) &&
            (a.operator_id ? log.operator_id === a.operator_id : true)
          );
          if (!hasDeptMatch) return false;
        }

        // 时间筛选
        if (startDate && a.timestamp) {
          const ts = a.timestamp.split('T')[0];
          if (ts < startDate) return false;
        }
        if (endDate && a.timestamp) {
          const ts = a.timestamp.split('T')[0];
          if (ts > endDate) return false;
        }

        // 严重程度筛选
        if (severityFilter && a.severity !== severityFilter) return false;

        return true;
      });

      currentPage = 1;
      renderAnomalyTable(currentPage);
    }

    // 重置筛选
    function resetFilter() {
      document.getElementById('deptFilter').value = '';
      document.getElementById('startDate').value = '${timeRange.min}';
      document.getElementById('endDate').value = '${timeRange.max}';
      document.getElementById('severityFilter').value = '';
      filteredAnomalies = [...allAnomalies];
      currentPage = 1;
      renderAnomalyTable(currentPage);
    }

    // 导出CSV
    function exportCsv() {
      if (filteredAnomalies.length === 0) {
        alert('没有可导出的异常记录');
        return;
      }

      const headers = ['严重程度', '异常类型', '操作者ID', '病历ID', '字段名', '描述', '异常分数', '时间戳'];
      const rows = filteredAnomalies.map(a => [
        a.severity === 'critical' ? '严重' : a.severity === 'high' ? '高风险' : a.severity === 'medium' ? '中风险' : '低风险',
        typeNames[a.type] || a.type,
        a.operator_id || '',
        a.record_id || '',
        a.field_name || '',
        a.description.replace(/"/g, '""'),
        (a.score * 100).toFixed(2) + '%',
        a.timestamp || ''
      ]);

      const csvContent = [headers, ...rows]
        .map(row => row.map(cell => \`"\${cell}"\`).join(','))
        .join('\\n');

      const BOM = '\\uFEFF';
      const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = \`异常记录_\${new Date().toISOString().split('T')[0]}.csv\`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }

    // 事件绑定
    document.getElementById('applyFilter').addEventListener('click', applyFilter);
    document.getElementById('resetFilter').addEventListener('click', resetFilter);
    document.getElementById('exportCsv').addEventListener('click', exportCsv);
    document.getElementById('prevPage').addEventListener('click', () => {
      if (currentPage > 1) {
        currentPage--;
        renderAnomalyTable(currentPage);
      }
    });
    document.getElementById('nextPage').addEventListener('click', () => {
      const totalPages = Math.ceil(filteredAnomalies.length / pageSize);
      if (currentPage < totalPages) {
        currentPage++;
        renderAnomalyTable(currentPage);
      }
    });

    // 初始渲染
    renderAnomalyTable(currentPage);
  </script>
</body>
</html>`;

  return html;
}

/**
 * 生成报告并写入文件
 */
export async function generateHtmlReportToFile(
  report: AnalysisReport,
  logs: AuditLog[],
  outputPath: string
): Promise<void> {
  const fs = await import('fs/promises');
  const html = generateHtmlReport(report, logs);
  await fs.writeFile(outputPath, html, 'utf-8');
}

export default generateHtmlReport;
