/**
 * 病历暗物质审计器 - CLI 入口
 * 处理命令行参数，调用分析引擎生成报告
 */

import { parseAuditLogs } from './parser/auditLogParser.js';
import { analyzeAuditLogs } from './engine/analysisEngine.js';
import { generateHtmlReportToFile } from './reporters/htmlReporter.js';
import { writeJSONToFile, outputToStdout } from './reporters/jsonReporter.js';
import type { CLIArgs } from './types/audit.js';

/**
 * 显示帮助信息
 */
const PACKAGE_VERSION = '1.0.0';
const MIN_NODE_VERSION = 18;

function showHelp(): void {
  const help = `
病历暗物质审计器 EMR Dark Matter Auditor v1.0.0

用法: npm start -- [选项]

选项:
  --input <path>        输入 CSV 文件路径（必需）
  --output <path>       输出目录路径（默认: ./output）
  --json                仅输出 JSON 到 stdout
  --report              仅生成 HTML 报告（不输出 JSON）
  --threshold <0-1>     异常检测阈值（默认: 0.5）
  --verbose             启用详细日志输出
  --help                显示帮助信息
  --version             显示版本信息

示例:
  npm start -- --input data/mock-audit-logs.csv
  npm start -- --input data/logs.csv --output ./results
  npm start -- --input data/logs.csv --json --threshold 0.7
  cat data/logs.csv | npm start -- --input -
`;
  console.log(help);
}

/**
 * 显示版本信息
 */
function showVersion(): void {
  console.log(`emr-dark-matter-auditor v${PACKAGE_VERSION}`);
}

/**
 * 检查 Node.js 版本是否符合要求
 */
function checkNodeVersion(): void {
  const nodeVersion = process.version;
  const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0], 10);

  if (majorVersion < MIN_NODE_VERSION) {
    console.error(`错误: Node.js 版本过低`);
    console.error(`当前版本: ${nodeVersion}`);
    console.error(`最低要求: v${MIN_NODE_VERSION}.0.0`);
    console.error(`请升级 Node.js 后再运行`);
    process.exit(1);
  }

  // 可选：输出版本提示（只在 verbose 模式）
  // console.error(`[CLI] Node.js 版本检查通过: ${nodeVersion}`);
}

/**
 * 解析命令行参数
 */
function parseArgs(): CLIArgs {
  const args: CLIArgs = {
    output: './output',
    threshold: 0.5,
    verbose: false,
    json: false,
    report: false,
    help: false,
    version: false,
  };

  const argv = process.argv.slice(2);

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    switch (arg) {
      case '--input':
        args.input = argv[++i];
        break;
      case '--output':
        args.output = argv[++i];
        break;
      case '--json':
        args.json = true;
        break;
      case '--report':
        args.report = true;
        break;
      case '--threshold':
        args.threshold = parseFloat(argv[++i]);
        if (isNaN(args.threshold) || args.threshold < 0 || args.threshold > 1) {
          console.error('错误: --threshold 必须是 0-1 之间的数字');
          process.exit(1);
        }
        break;
      case '--verbose':
        args.verbose = true;
        break;
      case '--help':
        args.help = true;
        break;
      case '--version':
        args.version = true;
        break;
      default:
        if (arg.startsWith('--')) {
          console.warn(`警告: 未知参数 ${arg}`);
        }
        break;
    }
  }

  return args;
}

/**
 * 确保输出目录存在
 */
async function ensureOutputDir(outputPath: string): Promise<void> {
  const fs = await import('fs/promises');
  try {
    await fs.mkdir(outputPath, { recursive: true });
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') {
      throw err;
    }
  }
}

/**
 * 主函数
 */
async function main(): Promise<void> {
  const args = parseArgs();

  // 检查 Node.js 版本
  checkNodeVersion();

  // 处理 --help
  if (args.help) {
    showHelp();
    return;
  }

  // 处理 --version
  if (args.version) {
    showVersion();
    return;
  }

  // 检查必需参数
  if (!args.input) {
    console.error('错误: 缺少必需参数 --input');
    console.error('使用 --help 查看帮助信息');
    process.exit(1);
  }

  if (args.verbose) {
    console.error('[CLI] 开始处理...');
    console.error(`[CLI] 输入文件: ${args.input}`);
  }

  try {
    // 1. 解析输入 CSV
    if (args.verbose) {
      console.error('[CLI] 正在解析审计日志...');
    }
    const logs = await parseAuditLogs(args.input!);

    if (logs.length === 0) {
      console.error('错误: 未能解析到任何有效的审计日志记录');
      process.exit(1);
    }

    if (args.verbose) {
      console.error(`[CLI] 成功解析 ${logs.length} 条审计日志`);
    }

    // 2. 执行分析
    if (args.verbose) {
      console.error('[CLI] 正在执行异常检测...');
    }
    const report = analyzeAuditLogs(logs, {
      threshold: args.threshold,
      verbose: args.verbose,
    });

    if (args.verbose) {
      console.error(`[CLI] 分析完成: 发现 ${report.anomalies.length} 个异常`);
    }

    // 3. 输出结果
    const outputDir = args.output || './output';

    // 如果没有指定 --json（默认同时输出 HTML 和 JSON）
    if (!args.json) {
      // 确保输出目录存在
      await ensureOutputDir(outputDir);

      // 生成 HTML 报告
      if (!args.json) {
        if (args.verbose) {
          console.error('[CLI] 正在生成 HTML 报告...');
        }
        const htmlPath = `${outputDir}/audit-report.html`;
        await generateHtmlReportToFile(report, logs, htmlPath);
        console.log(`HTML 报告已生成: ${htmlPath}`);
      }
    }

    // 如果没有指定 --report（默认同时输出 HTML 和 JSON）
    if (!args.report) {
      // 输出 JSON 到文件
      if (args.verbose) {
        console.error('[CLI] 正在生成 JSON 报告...');
      }
      const jsonPath = `${outputDir}/audit-result.json`;
      await writeJSONToFile(report, jsonPath);
      console.log(`JSON 结果已生成: ${jsonPath}`);
    }

    // 如果指定了 --json 参数，则额外输出到 stdout
    if (args.json) {
      if (args.verbose) {
        console.error('[CLI] 输出 JSON 到 stdout...');
      }
      outputToStdout(report);
    }

    // 4. 输出摘要信息
    console.log('\n========== 分析摘要 ==========');
    console.log(`总修改记录: ${report.summary.total_modifications}`);
    console.log(`涉及操作者: ${report.summary.unique_operators} 人`);
    console.log(`涉及病历: ${report.summary.unique_records} 条`);
    console.log(`检测到异常: ${report.anomalies.length} 个`);
    console.log(`高风险操作者: ${report.high_risk_operators.length} 人`);
    console.log(`高风险字段: ${report.high_risk_fields.length} 个`);
    console.log('==============================\n');

    if (args.verbose) {
      console.error('[CLI] 处理完成');
    }
  } catch (err) {
    console.error(`错误: ${(err as Error).message}`);
    if (args.verbose) {
      console.error(err);
    }
    process.exit(1);
  }
}

// 执行主函数
main();