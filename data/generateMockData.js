/**
 * 模拟病历审计日志数据生成器
 * 生成 1000+ 条记录，覆盖多种异常场景
 */
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_FILE = path.join(__dirname, 'mock-audit-logs.csv');
// 科室列表
const DEPARTMENTS = [
    '内科', '外科', '儿科', '妇产科', '骨科',
    '神经科', '心内科', '呼吸科', '消化科', '肿瘤科'
];
// 敏感字段列表
const SENSITIVE_FIELDS = [
    'diagnosis', 'surgery', 'death_flag', 'allergy_history',
    'main_diagnosis', 'secondary_diagnosis', 'operation_code'
];
// 普通字段列表
const NORMAL_FIELDS = [
    'blood_pressure', 'temperature', 'pulse', 'weight', 'height',
    'chief_complaint', 'present_illness', 'physical_exam',
    'lab_results', 'medication', 'dosage', 'frequency',
    'nursing_notes', 'discharge_summary'
];
// 操作者ID
const OPERATORS = [
    'DR001', 'DR002', 'DR003', 'DR004', 'DR005',
    'DR006', 'DR007', 'DR008', 'DR009', 'DR010',
    'NR001', 'NR002', 'NR003', 'NR004', 'NR005' // 护士
];
// 病历ID前缀（按科室）
const RECORD_PREFIXES = {
    '内科': 'MRMED',
    '外科': 'MRSUR',
    '儿科': 'MRPED',
    '妇产科': 'MROBG',
    '骨科': 'MRORT',
    '神经科': 'MRNEU',
    '心内科': 'MRCAR',
    '呼吸科': 'MRRES',
    '消化科': 'MRGAS',
    '肿瘤科': 'MRONC'
};
// 高风险操作者（高频修改者）
const HIGH_FREQUENCY_OPERATORS = ['DR003', 'DR007'];
// 代写风险操作者（修改他人病历比例高）
const GHOST_WRITE_OPERATORS = ['DR005', 'DR009'];
// 诊断数据
const DIAGNOSES = [
    '肺炎', '高血压', '糖尿病', '冠心病', '脑梗塞',
    '胃炎', '肝炎', '肾炎', '白血病', '肺癌'
];
// 手术名称
const SURGERIES = [
    '阑尾切除术', '胆囊切除术', '胃大部分切除术', '结肠癌根治术',
    '乳腺癌改良根治术', '人工关节置换术', '开颅血肿清除术'
];
// 值的变化范围
const BEFORE_VALUES = {
    'diagnosis': ['无', '待查', '疑似肺炎', '疑似高血压'],
    'surgery': ['无', '未行', '保守治疗'],
    'death_flag': ['0', 'false', '否'],
    'allergy_history': ['无', '无过敏史', '未发现过敏'],
    'blood_pressure': ['120/80', '118/76', '125/82'],
    'temperature': ['36.5', '36.8', '37.0'],
    'pulse': ['72', '75', '80'],
    'weight': ['65', '70', '68'],
    'height': ['170', '165', '175'],
    'chief_complaint': ['无', '待补充', '腹痛待查'],
    'default': ['正常', '无异常', '未见明显异常']
};
const AFTER_VALUES = {
    'diagnosis': ['肺炎', '高血压', '糖尿病', '冠心病'],
    'surgery': ['阑尾切除术', '胆囊切除术', '腹腔镜手术'],
    'death_flag': ['1', 'true', '是'],
    'allergy_history': ['青霉素过敏', '头孢过敏', '磺胺过敏'],
    'blood_pressure': ['140/90', '160/100', '135/88'],
    'temperature': ['38.5', '39.0', '38.2'],
    'pulse': ['95', '100', '110'],
    'weight': ['63', '68', '66'],
    'height': ['170', '165', '175'],
    'chief_complaint': ['腹痛3天', '发热2天', '咳嗽1周'],
    'default': ['已修改', '已更新', '补充中']
};
/**
 * 随机选择数组元素
 */
function randomChoice(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}
/**
 * 生成随机时间（工作时间内）
 */
function generateWorkingHoursTime(baseDate) {
    const date = new Date(baseDate);
    const hour = Math.floor(Math.random() * 10) + 8; // 8:00 - 17:59
    const minute = Math.floor(Math.random() * 60);
    const second = Math.floor(Math.random() * 60);
    date.setHours(hour, minute, second);
    return date;
}
/**
 * 生成非工作时间（22:00 - 06:00）
 */
function generateOffHoursTime(baseDate) {
    const date = new Date(baseDate);
    if (Math.random() > 0.5) {
        // 22:00 - 23:59
        const hour = Math.floor(Math.random() * 2) + 22;
        date.setHours(hour, Math.floor(Math.random() * 60), Math.floor(Math.random() * 60));
    }
    else {
        // 00:00 - 06:00
        const hour = Math.floor(Math.random() * 6);
        date.setHours(hour, Math.floor(Math.random() * 60), Math.floor(Math.random() * 60));
    }
    return date;
}
/**
 * 生成随机日期（在过去30天内）
 */
function generateRandomDate() {
    const now = new Date('2026-03-30T00:00:00Z');
    const daysAgo = Math.floor(Math.random() * 30);
    now.setDate(now.getDate() - daysAgo);
    return now;
}
/**
 * 获取字段的修改前值
 */
function getBeforeValue(fieldName) {
    const values = BEFORE_VALUES[fieldName] || BEFORE_VALUES['default'];
    return randomChoice(values);
}
/**
 * 获取字段的修改后值
 */
function getAfterValue(fieldName) {
    const values = AFTER_VALUES[fieldName] || AFTER_VALUES['default'];
    return randomChoice(values);
}
/**
 * 生成病历ID
 */
function generateRecordId(dept, index) {
    const prefix = RECORD_PREFIXES[dept] || 'MRGEN';
    return `${prefix}${String(index).padStart(6, '0')}`;
}
/**
 * 生成正常修改记录
 */
function generateNormalRecord(index) {
    const dept = randomChoice(DEPARTMENTS);
    const operator = randomChoice(OPERATORS);
    const field = randomChoice(NORMAL_FIELDS);
    const recordId = generateRecordId(dept, Math.floor(Math.random() * 500) + 1);
    const time = generateWorkingHoursTime(generateRandomDate());
    return [
        time.toISOString(),
        operator,
        recordId,
        field,
        'update',
        getBeforeValue(field),
        getAfterValue(field),
        dept
    ];
}
/**
 * 生成非工作时间修改记录
 */
function generateOffHoursRecord(index) {
    const dept = randomChoice(DEPARTMENTS);
    const operator = randomChoice(OPERATORS);
    const field = Math.random() > 0.5 ? randomChoice(NORMAL_FIELDS) : randomChoice(SENSITIVE_FIELDS);
    const recordId = generateRecordId(dept, Math.floor(Math.random() * 500) + 1);
    const time = generateOffHoursTime(generateRandomDate());
    return [
        time.toISOString(),
        operator,
        recordId,
        field,
        'update',
        getBeforeValue(field),
        getAfterValue(field),
        dept
    ];
}
/**
 * 生成敏感字段修改记录
 */
function generateSensitiveFieldRecord(index) {
    const dept = randomChoice(DEPARTMENTS);
    const operator = randomChoice(OPERATORS);
    const field = randomChoice(SENSITIVE_FIELDS);
    const recordId = generateRecordId(dept, Math.floor(Math.random() * 500) + 1);
    const time = generateWorkingHoursTime(generateRandomDate());
    return [
        time.toISOString(),
        operator,
        recordId,
        field,
        'update',
        getBeforeValue(field),
        getAfterValue(field),
        dept
    ];
}
/**
 * 生成高频修改者记录（同一操作者短时间内大量修改）
 */
function generateHighFrequencyRecord(index, highFreqOp) {
    const dept = randomChoice(DEPARTMENTS);
    const field = randomChoice(NORMAL_FIELDS.concat(SENSITIVE_FIELDS));
    const recordId = generateRecordId(dept, Math.floor(Math.random() * 500) + 1);
    // 高频修改者在短时间内集中修改
    const baseTime = new Date('2026-03-15T14:00:00Z');
    baseTime.setMinutes(baseTime.getMinutes() + Math.floor(Math.random() * 120));
    return [
        baseTime.toISOString(),
        highFreqOp,
        recordId,
        field,
        'update',
        getBeforeValue(field),
        getAfterValue(field),
        dept
    ];
}
/**
 * 生成代写风险记录（操作者修改不属于本科室的病历）
 */
function generateGhostWriteRecord(index) {
    const targetDept = randomChoice(DEPARTMENTS);
    const operator = randomChoice(GHOST_WRITE_OPERATORS);
    const field = Math.random() > 0.3 ? randomChoice(SENSITIVE_FIELDS) : randomChoice(NORMAL_FIELDS);
    const recordId = generateRecordId(targetDept, Math.floor(Math.random() * 500) + 1);
    const time = generateWorkingHoursTime(generateRandomDate());
    return [
        time.toISOString(),
        operator,
        recordId,
        field,
        'update',
        getBeforeValue(field),
        getAfterValue(field),
        targetDept
    ];
}
/**
 * 生成CSV行
 */
function toCSVLine(fields) {
    return fields.map(f => `"${f}"`).join(',');
}
/**
 * 主函数
 */
function main() {
    const TOTAL_RECORDS = 1100;
    const records = [];
    // CSV header
    const header = ['timestamp', 'operator_id', 'record_id', 'field_name', 'action_type', 'before_value', 'after_value', 'record_dept'];
    records.push(header);
    // 生成正常修改记录 (70%)
    const normalCount = Math.floor(TOTAL_RECORDS * 0.70);
    for (let i = 1; i <= normalCount; i++) {
        records.push(generateNormalRecord(i));
    }
    // 生成非工作时间修改记录 (10%)
    const offHoursCount = Math.floor(TOTAL_RECORDS * 0.10);
    for (let i = 1; i <= offHoursCount; i++) {
        records.push(generateOffHoursRecord(i));
    }
    // 生成敏感字段修改记录 (10%)
    const sensitiveCount = Math.floor(TOTAL_RECORDS * 0.10);
    for (let i = 1; i <= sensitiveCount; i++) {
        records.push(generateSensitiveFieldRecord(i));
    }
    // 生成高频修改者记录 (5%) - 每个高频修改者生成多条
    const highFreqCount = Math.floor(TOTAL_RECORDS * 0.05);
    for (const highFreqOp of HIGH_FREQUENCY_OPERATORS) {
        for (let i = 1; i <= highFreqCount / HIGH_FREQUENCY_OPERATORS.length; i++) {
            records.push(generateHighFrequencyRecord(i, highFreqOp));
        }
    }
    // 生成代写风险记录 (5%)
    const ghostWriteCount = TOTAL_RECORDS - normalCount - offHoursCount - sensitiveCount - highFreqCount;
    for (let i = 1; i <= ghostWriteCount; i++) {
        records.push(generateGhostWriteRecord(i));
    }
    // 写入文件
    const csvContent = records.map(r => toCSVLine(r)).join('\n');
    fs.writeFileSync(OUTPUT_FILE, csvContent, 'utf-8');
    console.log(`✅ 模拟数据生成完成！`);
    console.log(`📊 总记录数: ${records.length - 1}`);
    console.log(`📁 输出文件: ${OUTPUT_FILE}`);
    console.log(`   - 正常修改: ${normalCount} (${(normalCount / TOTAL_RECORDS * 100).toFixed(1)}%)`);
    console.log(`   - 非工作时间修改: ${offHoursCount} (${(offHoursCount / TOTAL_RECORDS * 100).toFixed(1)}%)`);
    console.log(`   - 敏感字段修改: ${sensitiveCount} (${(sensitiveCount / TOTAL_RECORDS * 100).toFixed(1)}%)`);
    console.log(`   - 高频修改者: ${highFreqCount} (${(highFreqCount / TOTAL_RECORDS * 100).toFixed(1)}%)`);
    console.log(`   - 代写风险: ${ghostWriteCount} (${(ghostWriteCount / TOTAL_RECORDS * 100).toFixed(1)}%)`);
}
main();
//# sourceMappingURL=generateMockData.js.map