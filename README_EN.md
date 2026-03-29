# EMR Dark Matter Auditor

Analyzes "dark matter" in medical record modification logs — patterns of deleted, modified, and overwritten content. Through multi-dimensional anomaly detection across time, operator, and field dimensions, identifies suspicious modification behaviors and generates visualized audit reports.

## Features

- **Time Dimension Analysis**: Off-hours modification detection, weekend/holiday modification frequency analysis, time interval anomaly detection
- **Operator Dimension Analysis**: Modification frequency anomaly, ghostwriting risk detection, operator-department correlation analysis
- **Field Dimension Analysis**: Sensitive field (diagnosis, surgery, death, allergy history) modification monitoring, associated field sync modification rate
- **Entropy Analysis**: Randomness analysis of modification content to identify abnormal fluctuations
- **Visualized Reports**: ECharts heatmaps, ranking charts, timeline charts, dark matter distribution charts
- **JSON Output**: Structured results for secondary processing

## Input Format

CSV file with the following fields:

| Field | Type | Description |
|-------|------|-------------|
| timestamp | string | Modification time, format: YYYY-MM-DD HH:mm:ss |
| operator_id | string | Operator ID |
| record_id | string | Medical record ID |
| field_name | string | Field name |
| action_type | string | Action type: create/update/delete |
| before_value | string | Value before modification |
| after_value | string | Value after modification |
| record_dept | string | Department the record belongs to |

## Installation

```bash
npm install
```

## System Requirements

- **Node.js**: >= 18.0.0
- **Operating System**: Windows, Linux, macOS all supported
- **Memory**: 4GB or more recommended
- **Disk Space**: 200MB (excluding analysis data)

## Configuration

This project supports configuration via environment variables or `.env` file.

### Quick Configuration

1. Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

2. Edit the `.env` file and fill in actual values

### Configuration Options

| Option | Description | Default |
|--------|-------------|---------|
| `HOLIDAY_FILE` | Custom holiday data file path (JSON format) | Built-in 2024 official holidays |
| `OUTPUT_DIR` | Analysis results output directory | `./output` |
| `SENSITIVE_FIELDS_FILE` | Sensitive fields list file path | Built-in sensitive fields list |

### Future Extensions (Reserved)

| Option | Description |
|--------|-------------|
| `API_KEY` | External API key (for LLM-assisted analysis) |
| `API_ENDPOINT` | External API endpoint |
| `LOG_LEVEL` | Log level (debug/info/warn/error) |
| `MAX_CONCURRENCY` | Maximum concurrent analysis count |

## Usage

### Basic Usage

```bash
# Generate mock data
npm run generate-mock

# Run analysis
npm run analyze -- --input data/mock-audit-logs.csv
```

### Command Line Arguments

| Argument | Description | Default |
|----------|-------------|---------|
| --input | Input CSV file path (required) | - |
| --output | Output directory | ./output |
| --json | Output JSON format results | false |
| --report | Output HTML visualization report | true |
| --verbose | Show detailed analysis process | false |
| --threshold | Anomaly detection threshold (0-1) | 0.5 |
| --help | Show help information | - |
| --version | Show version information | - |

### Examples

```bash
# Full analysis and report generation
npm run analyze -- --input ./data/audit-log.csv --output ./output

# JSON output only
npm run analyze -- --input ./data/audit-log.csv --json

# Adjust anomaly detection sensitivity
npm run analyze -- --input ./data/audit-log.csv --threshold 0.7

# Debug mode
npm run analyze -- --input ./data/audit-log.csv --verbose
```

## Output Format

### HTML Report

Visualized reports include the following charts:

1. **Modification Behavior Heatmap**: Time (hour) × Department, showing modification frequency distribution
2. **Anomalous Modifier Ranking**: Sorted by anomaly score to identify high-risk operators
3. **Sensitive Field Modification Timeline**: Modification timeline for sensitive fields like diagnosis and surgery
4. **Dark Matter Distribution Chart**: Proportion and distribution of various anomalous modifications

### JSON Output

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

## Sample Data

`data/mock-audit-logs.csv` contains 1000+ simulated audit logs, covering the following scenarios:

- Normal modification records (70%)
- Off-hours modifications (10%)
- Sensitive field modifications (10%)
- High-frequency modifiers (5%)
- Ghostwriting risk (5%)

## Tech Stack

- **Runtime**: Node.js >= 18
- **Language**: TypeScript
- **Visualization**: ECharts 5
- **CSV Parsing**: csv-parse

## Project Structure

```
emr-dark-matter-auditor/
├── src/
│   ├── analyzers/        # Anomaly detection modules
│   ├── engine/           # Analysis engine
│   ├── parser/           # CSV parser
│   ├── reporters/        # Report generation
│   └── types/            # Type definitions
├── data/                 # Sample data
├── output/              # Analysis output
├── README.md
└── package.json
```

## Use Cases

- **Hospital IT Department**: Medical record modification behavior auditing
- **Medical Affairs Department**: Sensitive operation monitoring
- **Quality Control Office**: Modification pattern analysis
- **Hospital Grade Review Preparation**: Audit log compliance self-inspection

## FAQ

### Q1: What are the requirements for the input CSV file?

**Answer**: The CSV file must contain the following required fields:
- `timestamp`: Modification time, format `YYYY-MM-DD HH:mm:ss`
- `operator_id`: Unique operator identifier
- `record_id`: Unique medical record identifier
- `field_name`: Name of the modified field
- `action_type`: Action type, supports `create`, `update`, `delete`
- `before_value`: Value before modification
- `after_value`: Value after modification
- `record_dept`: Department the record belongs to

**Notes**:
- The first row should be the header (field names)
- UTF-8 encoding is recommended
- Date-time format must be strictly followed, otherwise records will be skipped

### Q2: How to adjust the sensitivity of anomaly detection?

**Answer**: Use the `--threshold` parameter, range 0-1:
- `0.3`: High sensitivity, detect more anomalies (possibly higher false positive rate)
- `0.5` (default): Balanced mode
- `0.7`: Low sensitivity, report only high-confidence anomalies

```bash
npm run analyze -- --input ./data/audit-log.csv --threshold 0.3
```

### Q3: What to do if HTML report cannot open or shows blank?

**Answer**:
1. Ensure using a modern browser (Chrome, Firefox, Edge, Safari latest version)
2. The report is based on ECharts 5 and requires network connection to load CDN resources
3. For offline use, use `--json` parameter to output JSON results

### Q4: How to optimize slow analysis speed?

**Answer**:
1. It is recommended that a single analysis should not exceed 100,000 records
2. Using `--threshold` to increase the threshold can reduce computation
3. Disabling `--verbose` mode can improve performance

### Q5: What are the sensitive fields? How to customize them?

**Answer**: Default sensitive fields include:
- Diagnosis related: `diagnosis`, `main_diagnosis`, `secondary_diagnosis`
- Surgery related: `surgery`, `operation_name`, `operation_date`
- Death related: `death_date`, `death_reason`
- Allergy history: `allergy`, `allergy_history`

**Customization**: Modify the `SENSITIVE_FIELDS` array in `src/analyzers/fieldAnomalyDetector.ts`.

### Q6: How to interpret the overall anomaly score (overallScore)?

**Answer**:
- `0.0 - 0.3`: Low risk, modification behavior is normal
- `0.3 - 0.5`: Medium-low risk, recommend monitoring
- `0.5 - 0.7`: Medium risk, recommend investigation
- `0.7 - 1.0`: High risk, requires urgent attention

### Q7: What is ghostwriting risk (代写风险分数)?

**Answer**: Ghostwriting risk refers to the proportion of medical records modified by an operator that belong to others. Calculation method:
- Count the number of times each operator modifies "others'" medical records
- Divide by the operator's total modification count
- A high proportion indicates possible ghostwriting behavior

### Q8: Does it support batch analysis of multiple files?

**Answer**: Current version does not support batch analysis of multiple files. You can use the following workaround:
```bash
# Linux/Mac
for f in ./data/*.csv; do npm run analyze -- --input "$f" --output "./output/$(basename "$f")"; done

# Windows PowerShell
Get-ChildItem ./data/*.csv | ForEach-Object { npm run analyze -- --input $_.FullName --output "./output/$($_.BaseName)" }
```

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
