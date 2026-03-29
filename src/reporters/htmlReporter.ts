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
      padding: 40px 0;
      border-bottom: 1px solid rgba(255,255,255,0.1);
      margin-bottom: 30px;
    }
    .header h1 {
      font-size: 36px;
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
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 20px;
      margin-bottom: 30px;
    }
    .stat-card {
      background: linear-gradient(135deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.05) 100%);
      border-radius: 16px;
      padding: 24px;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .stat-card .label {
      color: rgba(255,255,255,0.6);
      font-size: 14px;
      margin-bottom: 8px;
    }
    .stat-card .value {
      font-size: 32px;
      font-weight: 600;
      color: #00d4ff;
    }
    .stat-card .sub {
      color: rgba(255,255,255,0.4);
      font-size: 12px;
      margin-top: 4px;
    }
    .stat-card.alert .value { color: #ff6b6b; }
    .stat-card.warning .value { color: #feca57; }
    .chart-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 20px;
      margin-bottom: 30px;
    }
    .chart-grid.full-width { grid-template-columns: 1fr; }
    .chart-card {
      background: linear-gradient(135deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.05) 100%);
      border-radius: 16px;
      padding: 20px;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .chart-card h3 {
      font-size: 16px;
      font-weight: 500;
      margin-bottom: 16px;
      color: rgba(255,255,255,0.9);
    }
    .chart { width: 100%; height: 350px; }
    .chart.full { height: 400px; }
    .anomaly-list {
      background: linear-gradient(135deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.05) 100%);
      border-radius: 16px;
      padding: 24px;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .anomaly-list h3 {
      font-size: 16px;
      font-weight: 500;
      margin-bottom: 16px;
    }
    .anomaly-item {
      padding: 12px 16px;
      margin-bottom: 8px;
      border-radius: 8px;
      background: rgba(255,255,255,0.05);
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .anomaly-item .severity {
      width: 8px;
      height: 8px;
      border-radius: 50%;
    }
    .anomaly-item .severity.critical { background: #ff4757; box-shadow: 0 0 8px #ff4757; }
    .anomaly-item .severity.high { background: #ff6b6b; }
    .anomaly-item .severity.medium { background: #feca57; }
    .anomaly-item .severity.low { background: #26de81; }
    .anomaly-item .content { flex: 1; }
    .anomaly-item .type {
      font-size: 12px;
      color: rgba(255,255,255,0.5);
      margin-bottom: 4px;
    }
    .anomaly-item .desc { font-size: 14px; color: rgba(255,255,255,0.9); }
    .anomaly-item .score {
      font-size: 12px;
      padding: 4px 8px;
      border-radius: 4px;
      background: rgba(255,255,255,0.1);
    }
    .footer {
      text-align: center;
      padding: 30px 0;
      color: rgba(255,255,255,0.4);
      font-size: 12px;
      border-top: 1px solid rgba(255,255,255,0.1);
      margin-top: 30px;
    }
    @media (max-width: 768px) {
      .chart-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>病历暗物质审计报告</h1>
      <div class="subtitle">生成时间: ${new Date(report.generated_at).toLocaleString('zh-CN')}</div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="label">总修改记录</div>
        <div class="value">${summary.total_modifications.toLocaleString()}</div>
        <div class="sub">涉及 ${summary.unique_operators} 名操作者，${summary.unique_records} 条病历</div>
      </div>
      <div class="stat-card alert">
        <div class="label">检测到异常</div>
        <div class="value">${anomalyCount}</div>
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

    ${report.anomalies.length > 0 ? `
    <div class="anomaly-list">
      <h3>异常详情列表（显示前 20 条）</h3>
      ${report.anomalies.slice(0, 20).map(a => `
        <div class="anomaly-item">
          <div class="severity ${a.severity}"></div>
          <div class="content">
            <div class="type">${a.type.replace('_', ' ')} ${a.operator_id ? `• 操作者: ${a.operator_id}` : ''}</div>
            <div class="desc">${a.description}</div>
          </div>
          <div class="score">${(a.score * 100).toFixed(0)}%</div>
        </div>
      `).join('')}
    </div>
    ` : ''}

    <div class="footer">
      病历暗物质审计器 EMR Dark Matter Auditor v1.0.0<br>
      基于多维度异常检测算法生成
    </div>
  </div>

  <script>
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
