#!/usr/bin/env node
/**
 * 事实一致性巡检
 *
 * GEO 的核心风险不是「没有内容」，而是「同一个事实有多个版本」。
 * AI 引擎交叉验证时一旦发现官网自相矛盾（页 A 说 2018、页 B 说 2014、
 * 页脚写「春风园区」而资质页写「188 号」），会直接判定不可信 → 不引用。
 *
 * 本脚本做两件事：
 *   1. 断言关键事实在代码里的存在性（改坏了要报错）
 *   2. 扫描硬编码的冲突值（页面上若再出现旧口径就报错）
 *
 * 用法：node scripts/check-facts.mjs
 * 接入 CI：npm run check:facts
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');

let errors = 0;
let warnings = 0;

function fail(msg) {
  console.error(`✗ ${msg}`);
  errors++;
}
function warn(msg) {
  console.warn(`⚠ ${msg}`);
  warnings++;
}

/** 递归遍历源码目录 */
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next') continue;
      walk(p, out);
    } else if (['.ts', '.tsx'].includes(extname(p))) {
      out.push(p);
    }
  }
  return out;
}

const files = walk(SRC);
const rel = (p) => p.replace(`${ROOT}/`, '');

/** ── 1. 关键事实必须存在 ───────────────────────────────── */
console.log('▸ 检查关键事实源');
const factsPath = join(SRC, 'lib/facts.ts');
const facts = readFileSync(factsPath, 'utf8');

const REQUIRED_FACTS = [
  ['parentCompany', /parentCompany:\s*2018/],
  ['outdoorBrand', /outdoorBrand:\s*2014/],
  ['contact.hotline', /hotline:\s*SITE\.hotline/],
  ['address.full', /full:\s*SITE\.headquarters/],
  ['waterproofMm', /waterproofMm:\s*10000/],
  ['downFillGram', /downFillGram:\s*95/],
  ['grossMargin', /grossMargin:\s*0\.42/],
  ['paybackMonths', /paybackMonths:\s*8/],
];

for (const [name, re] of REQUIRED_FACTS) {
  if (!re.test(facts)) fail(`facts.ts 缺少或改动了关键事实：${name}`);
}
if (!facts.includes('CONFLICT') && !facts.includes('待裁定')) {
  warn('facts.ts 未见冲突标记，确认 3 处待裁定事实是否已处理');
}

/** ── 2. 页面不得再硬编码冲突值 ───────────────────────────── */
console.log('▸ 扫描页面硬编码的冲突口径');

// 允许出现在 facts.ts / seo.ts / llms.txt / 校验脚本本身
const ALLOW = ['lib/facts.ts', 'lib/seo.ts', 'lib/products.ts'];

/** 冲突值 → 说明 */
const CONFLICTS = [
  { re: /188\s*号春风/, desc: '旧地址门牌号「188 号春风集团」（与 site.ts 的「春风园区」冲突）' },
  { re: /2014\s*年\s*(?:创立|成立|起家|创办)/, desc: '创立年份 2014（应通过 facts.ts 并注明主体）' },
  { re: /9\s*年磨一剑/, desc: '旧 slogan「9 年磨一剑」' },
  { re: /思美杋/, desc: '旧主体名「思美杋」（现为浙江思杋服饰有限公司，历史沿革处除外）' },
];

for (const f of files) {
  const r = rel(f);
  if (ALLOW.some((a) => r.includes(a))) continue;
  // 历史沿革组件允许出现旧名
  if (r.includes('Timeline') || r.includes('about-client')) continue;

  const src = readFileSync(f, 'utf8');
  for (const c of CONFLICTS) {
    if (c.re.test(src)) {
      fail(`${r} 出现硬编码冲突值：${c.desc}`);
    }
  }
}

/** ── 3. 页面 title 必须唯一 ─────────────────────────────── */
console.log('▸ 检查页面 title 唯一性');
const titles = new Map();
for (const f of files) {
  if (!f.endsWith('page.tsx')) continue;
  const src = readFileSync(f, 'utf8');
  const m = src.match(/export const metadata[^=]*=\s*buildMetadata\(\s*'(\w+)'/);
  if (!m) continue;
  const key = m[1];
  if (titles.has(key)) {
    fail(`seo key 重复：${key}（${titles.get(key)} 与 ${rel(f)}）`);
  }
  titles.set(key, rel(f));
}
console.log(`  已用 seo key：${titles.size} 个`);

/** ── 4. 关键页面必须挂 metadata ─────────────────────────── */
console.log('▸ 检查关键公开页是否已拆分并挂 metadata');
const MUST_HAVE_META = [
  '/',
  '/about',
  '/solution',
  '/qualifications',
  '/franchise',
  '/contact',
  '/pricing',
  '/partner',
  '/products',
  '/stores',
  '/content',
  '/business-school',
  '/configurator',
  '/manual',
  '/resources',
];

for (const route of MUST_HAVE_META) {
  const p = join(SRC, 'app', route.replace(/^\//, ''), 'page.tsx');
  if (route === '/') {
    const src = readFileSync(p, 'utf8');
    if (!/export const metadata/.test(src)) fail(`首页缺少 metadata`);
    continue;
  }
  let src;
  try {
    src = readFileSync(p, 'utf8');
  } catch {
    fail(`${route} 缺少 page.tsx`);
    continue;
  }
  if (!/export const metadata/.test(src)) {
    fail(`${route} 缺少 metadata（页面仍是 'use client' 客户端组件）`);
  }
}

/** ── 5. Schema 与 sitemap 一致性 ───────────────────────── */
console.log('▸ 检查 sitemap 与实际路由一致性');
const sitemap = readFileSync(join(SRC, 'app/sitemap.ts'), 'utf8');
const sitemapPaths = [...sitemap.matchAll(/path:\s*'([^']+)'/g)].map((m) => m[1]);
for (const sp of sitemapPaths) {
  const dir = join(SRC, 'app', sp.replace(/^\//, ''));
  let exists = false;
  try {
    exists = statSync(dir).isDirectory();
  } catch {
    /* ignore */
  }
  if (!exists) {
    fail(`sitemap 收录了不存在的路由：${sp}`);
  }
}
console.log(`  sitemap 收录 ${sitemapPaths.length} 条`);

/** ── 结果 ───────────────────────────────────────────────── */
console.log('');
if (errors > 0) {
  console.error(`✗ 事实巡检未通过：${errors} 项错误，${warnings} 项警告`);
  process.exit(1);
}
console.log(`✓ 事实巡检通过（${warnings} 项警告）`);
