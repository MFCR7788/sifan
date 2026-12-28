#!/usr/bin/env node
/**
 * 生成 / 校验报价单快照 src/app/api/pricing/pricing-data.json
 *
 * 背景（2026-12-29 评审整改 P2-3）：
 *   线上只部署 .next 与 kb/，不带 assets/（xlsx 不在服务器上），
 *   /api/pricing 在找不到 xlsx 时退回构建期快照 pricing-data.json。
 *   快照与 assets/新零售产品报价单.xlsx 之间此前没有任何校验 —— 改了表忘记重新生成，
 *   线上会静默继续用旧价格（第二份真相）。
 *
 * 用法：
 *   node scripts/gen-pricing.mjs           # 由 xlsx 重新生成快照（prebuild 自动执行）
 *   node scripts/gen-pricing.mjs --check   # 只校验快照与 xlsx 是否一致，不一致 exit 1
 *
 * 注意：价格覆盖规则（区域合伙人（新）=500、多平台抓单=8000）必须与
 *       src/app/api/pricing/route.ts 的 loadPricing() 保持一致，改一处要同步改另一处。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const XLSX_FILE = path.join(ROOT, 'assets', '新零售产品报价单.xlsx');
const OUT_FILE = path.join(ROOT, 'src', 'app', 'api', 'pricing', 'pricing-data.json');

const CHECK_ONLY = process.argv.includes('--check');

function fail(msg) {
  console.error(`[pricing] ✗ ${msg}`);
  process.exit(1);
}

if (!fs.existsSync(XLSX_FILE)) {
  fail(`找不到报价单源文件 ${path.relative(ROOT, XLSX_FILE)}`);
}

const workbook = XLSX.read(fs.readFileSync(XLSX_FILE), { type: 'buffer' });
const sheetName = workbook.SheetNames[0];
const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);

// 与 route.ts loadPricing() 完全一致的价格覆盖
for (const item of rows) {
  if (item['功能名称'] === '区域合伙人（新）') item['价格/月'] = 500; // 6000 / 12
  if (item['功能名称'] === '多平台抓单') item['价格/月'] = 8000; // 96000 / 12
}

const next = JSON.stringify(rows, null, 2) + '\n';
const prev = fs.existsSync(OUT_FILE) ? fs.readFileSync(OUT_FILE, 'utf-8') : null;

if (CHECK_ONLY) {
  if (prev === null) fail(`快照文件不存在：${path.relative(ROOT, OUT_FILE)}（先跑 npm run build 或 node scripts/gen-pricing.mjs）`);
  if (prev !== next) {
    let prevRows = [];
    try {
      prevRows = JSON.parse(prev);
    } catch {
      /* 快照损坏按不一致处理 */
    }
    const diffs = [];
    const max = Math.max(prevRows.length, rows.length);
    for (let i = 0; i < max; i++) {
      const a = JSON.stringify(prevRows[i] ?? null);
      const b = JSON.stringify(rows[i] ?? null);
      if (a !== b) diffs.push(`  #${i + 1}\n    快照: ${a}\n    表格: ${b}`);
      if (diffs.length >= 5) break;
    }
    console.error(`[pricing] ✗ pricing-data.json 与 assets/新零售产品报价单.xlsx 不一致（快照 ${prevRows.length} 行 / 表格 ${rows.length} 行）。`);
    if (diffs.length) console.error(diffs.join('\n'));
    console.error('[pricing] 修复：node scripts/gen-pricing.mjs 重新生成快照（或 npm run build，prebuild 会自动生成）');
    process.exit(1);
  }
  console.log(`[pricing] ✓ 快照与报价单一致（${rows.length} 行）`);
  process.exit(0);
}

if (prev === next) {
  console.log(`[pricing] ✓ 快照已是最新，无需重写（${rows.length} 行）`);
  process.exit(0);
}
fs.writeFileSync(OUT_FILE, next, 'utf-8');
console.log(`[pricing] ✓ 已生成 ${path.relative(ROOT, OUT_FILE)}（${rows.length} 行）`);
