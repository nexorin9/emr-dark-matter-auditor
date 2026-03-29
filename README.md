# 病历暗物质审计器 (EMR Dark Matter Auditor)

分析病历修改日志中的"暗物质"——被删除、修改、覆盖的内容模式。通过时间、操作者、字段多维度异常检测，识别可疑修改行为，生成可视化审计报告。

## 功能特性

- **时间维度分析**：非工作时间修改检测、周末/节假日修改频率分析、修改时间间隔异常
- **操作者维度分析**：修改频率异常、代写风险检测、操作者与科室关联分析
- **字段维度分析**：敏感字段（诊断、手术、死亡、过敏史）修改监控、关联字段同步修改率
- **熵值分析**：修改内容随机性分析，识别异常波动
- **可视化报告**：ECharts 热力图、排名图、时序图、暗物质分布图
- **JSON 输出**：结构化结果，便于二次处理

## 输入格式

CSV 文件，包含以下字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| timestamp | string | 修改时间，格式：YYYY-MM-DD HH:mm:ss |
| operator_id | string | 操作者 ID |
| record_id | string | 病历记录 ID |
| field_name | string | 字段名称 |
| action_type | string | 操作类型：create/update/delete |
| before_value | string | 修改前值 |
| after_value | string | 修改后值 |
| record_dept | string | 病历所属科室 |

## 安装

```bash
npm install
```

## 系统要求

- **Node.js**: >= 18.0.0
- **操作系统**: Windows、Linux、macOS 均支持
- **内存**: 建议 4GB 以上
- **磁盘空间**: 200MB（不含分析数据）

## 配置

本项目支持通过环境变量或 `.env` 文件进行配置。

### 快速配置

1. 复制 `.env.example` 为 `.env`：
```bash
cp .env.example .env
```

2. 编辑 `.env` 文件，填入实际值

### 配置项说明

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `HOLIDAY_FILE` | 自定义节假日数据文件路径（JSON 格式） | 内置 2024 年法定节假日 |
| `OUTPUT_DIR` | 分析结果输出目录 | `./output` |
| `SENSITIVE_FIELDS_FILE` | 敏感字段列表文件路径 | 内置敏感字段列表 |

### 未来扩展项（预留）

| 配置项 | 说明 |
|--------|------|
| `API_KEY` | 外部 API 密钥（用于 LLM 辅助分析） |
| `API_ENDPOINT` | 外部 API 端点地址 |
| `LOG_LEVEL` | 日志级别（debug/info/warn/error） |
| `MAX_CONCURRENCY` | 最大并发分析数 |

## 使用方法

### 基本用法

```bash
# 生成模拟数据
npm run generate-mock

# 运行分析
npm run analyze -- --input data/mock-audit-logs.csv
```

### 命令行参数

| 参数 | 说明 | 默认值 |
|------|------|--------|
| --input | 输入 CSV 文件路径（必填） | - |
| --output | 输出目录 | ./output |
| --json | 输出 JSON 格式结果 | false |
| --report | 输出 HTML 可视化报告 | true |
| --verbose | 显示详细分析过程 | false |
| --threshold | 异常检测阈值 (0-1) | 0.5 |
| --help | 显示帮助信息 | - |
| --version | 显示版本信息 | - |

### 示例

```bash
# 完整分析并生成报告
npm run analyze -- --input ./data/audit-log.csv --output ./output

# 仅输出 JSON
npm run analyze -- --input ./data/audit-log.csv --json

# 调整异常检测敏感度
npm run analyze -- --input ./data/audit-log.csv --threshold 0.7

# 调试模式
npm run analyze -- --input ./data/audit-log.csv --verbose
```

## 输出格式

### HTML 报告

可视化报告包含以下图表：

1. **修改行为热力图**：时间（小时）× 科室，展示修改频率分布
2. **异常修改者排名**：按异常分数排序，识别高风险操作者
3. **敏感字段修改时序图**：诊断、手术等敏感字段的修改时间线
4. **暗物质分布图**：各类异常修改的占比与分布

### JSON 输出

```json
{
  "summary": {
    "totalRecords": 1000,
    "totalAnomalies": 45,
    "anomalyRate": 0.045
  },
  "timeAnomalies": [...],
  "operatorAnomalies": [...],
  "fieldAnomalies": [...],
  "entropyResults": [...],
  "overallScore": 0.72
}
```

## 示例数据

`data/mock-audit-logs.csv` 包含 1000+ 条模拟审计日志，覆盖以下场景：

- 正常修改记录（70%）
- 非工作时间修改（10%）
- 敏感字段修改（10%）
- 高频率修改者（5%）
- 代写风险（5%）

## 技术栈

- **运行时**：Node.js >= 18
- **语言**：TypeScript
- **可视化**：ECharts 5
- **CSV 解析**：csv-parse

## 项目结构

```
emr-dark-matter-auditor/
├── src/
│   ├── analyzers/        # 异常检测模块
│   ├── engine/           # 分析引擎
│   ├── parser/           # CSV 解析
│   ├── reporters/        # 报告生成
│   └── types/            # 类型定义
├── data/                 # 示例数据
├── output/              # 分析输出
├── README.md
└── package.json
```

## 使用场景

- 医院信息科：病历修改行为审计
- 医务科：敏感操作监控
- 质控办：修改模式分析
- 等级评审准备：审计日志合规性自查

## 常见问题

### Q1: 输入 CSV 文件有哪些要求？

**答**：CSV 文件需包含以下必填字段：
- `timestamp`：修改时间，格式为 `YYYY-MM-DD HH:mm:ss`
- `operator_id`：操作者唯一标识
- `record_id`：病历记录唯一标识
- `field_name`：被修改的字段名称
- `action_type`：操作类型，支持 `create`、`update`、`delete`
- `before_value`：修改前的值
- `after_value`：修改后的值
- `record_dept`：病历所属科室

**注意**：
- 第一行应为表头（字段名）
- 文件编码建议使用 UTF-8
- 日期时间格式必须严格遵守，否则会被跳过

### Q2: 如何调整异常检测的敏感度？

**答**：使用 `--threshold` 参数，范围为 0-1：
- `0.3`：高敏感度，检测更多异常（可能误报率高）
- `0.5`（默认）：平衡模式
- `0.7`：低敏感度，只报告高置信度异常

```bash
npm run analyze -- --input ./data/audit-log.csv --threshold 0.3
```

### Q3: HTML 报告无法打开或显示空白怎么办？

**答**：
1. 确保使用现代浏览器（Chrome、Firefox、Edge、Safari 最新版本）
2. 报告基于 ECharts 5，需要网络连接加载 CDN 资源
3. 如需离线使用，可使用 `--json` 参数输出 JSON 结果

### Q4: 分析速度慢如何优化？

**答**：
1. 建议单次分析数据量不超过 10 万条记录
2. 使用 `--threshold` 提高阈值可减少计算量
3. 关闭 `--verbose` 模式可提升性能

### Q5: 敏感字段有哪些？如何自定义？

**答**：默认敏感字段包括：
- 诊断相关：`diagnosis`、`main_diagnosis`、`secondary_diagnosis`
- 手术相关：`surgery`、`operation_name`、`operation_date`
- 死亡相关：`death_date`、`death_reason`
- 过敏史：`allergy`、`allergy_history`

**自定义方法**：修改 `src/analyzers/fieldAnomalyDetector.ts` 中的 `SENSITIVE_FIELDS` 数组。

### Q6: 如何解读综合异常分数 (overallScore)？

**答**：
- `0.0 - 0.3`：低风险，修改行为正常
- `0.3 - 0.5`：中低风险，建议关注
- `0.5 - 0.7`：中等风险，建议核查
- `0.7 - 1.0`：高风险，需要重点关注

### Q7: 代写风险 (代写风险分数) 是什么？

**答**：代写风险指操作者修改他人病历的比例。计算方式：
- 统计每个操作者修改"他人"病历的次数
- 除以该操作者总修改次数
- 比例过高说明可能存在代写行为

### Q8: 支持批量分析多个文件吗？

**答**：当前版本不支持批量分析多个文件。可使用以下方式绕过：
```bash
# Linux/Mac
for f in ./data/*.csv; do npm run analyze -- --input "$f" --output "./output/$(basename "$f")"; done

# Windows PowerShell
Get-ChildItem ./data/*.csv | ForEach-Object { npm run analyze -- --input $_.FullName --output "./output/$($_.BaseName)" }
```

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
