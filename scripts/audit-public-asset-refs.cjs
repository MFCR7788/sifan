#!/usr/bin/env node
/**
 * 静态资源清理证据脚本：核对已删除的 public 资源是否仍被数据库引用
 *
 * 背景（2026-12-29 评审整改 · 需要补的证据）：
 *   性能第二批 commit 646f9da 删除了 114 个「源码扫描零引用」的 public 静态资源。
 *   源码扫描已由评审人独立复核，但数据库里的动态内容（富文本 / 封面 URL / 资源中心条目 /
 *   AI 助手知识库等）是否还存着这些路径，需要连库核对并留档（docs/perf-batch2-public-cleanup-evidence.md）。
 *
 * 做法：
 *   1) 从 git 取 646f9da 删除的文件清单（public/ 下，转成 URL 形态，去掉前导 /，如 assets/1.png）；
 *   2) 枚举 public schema 下所有表的 text / varchar / jsonb 列，对每张表一条查询统计各列命中数
 *      （col::text LIKE ANY(patterns)）；
 *   3) 汇总：命中为 0 的表列不打印；非 0 的打印列名 + 命中数；
 *   4) 额外对 content_assets / resources / knowledge_base 输出总行数与命中详情，便于人工复核。
 *
 * 用法：
 *   node scripts/audit-public-asset-refs.cjs                # 默认读 .env.production 的 DATABASE_URL
 *   node scripts/audit-public-asset-refs.cjs --local        # 读本机环境变量 DATABASE_URL（如测试库）
 * 只读查询，不写库。
 */
const dotenv = require('dotenv');
const path = require('path');
const { execSync } = require('child_process');
const { Client } = require('pg');

const REPO = path.dirname(__dirname);
if (!process.argv.includes('--local')) {
  dotenv.config({ path: path.join(REPO, '.env.production') });
}
const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('缺少 DATABASE_URL');
  process.exit(1);
}

// 1) 删除清单
const raw = execSync('git diff --name-status 646f9da^ 646f9da', { cwd: REPO, encoding: 'utf-8' });
const deletedUrls = raw
  .split('\n')
  .map((l) => l.trim().split(/\s+/))
  .filter((p) => p[0] === 'D' && p[1] && p[1].startsWith('public/'))
  .map((p) => p[1].slice('public/'.length)); // assets/1.png
const patterns = deletedUrls.map((u) => `%${u}%`);

(async () => {
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  console.log(`目标库：${dbUrl.replace(/:\/\/[^@]+@/, '://***@')}`);
  console.log(`已删除资源清单：${deletedUrls.length} 条（来自 commit 646f9da）\n`);

  // 2) 枚举所有文本列
  const cols = await client.query(
    `select table_name, column_name
       from information_schema.columns
      where table_schema = 'public'
        and data_type in ('text', 'character varying', 'jsonb')
      order by table_name, ordinal_position`
  );
  const byTable = new Map();
  for (const r of cols.rows) {
    if (!byTable.has(r.table_name)) byTable.set(r.table_name, []);
    byTable.get(r.table_name).push(r.column_name);
  }

  // 3) 全库扫描：每表一条 UNION ALL 查询
  console.log(`=== 全库文本列扫描：${byTable.size} 张表 / ${cols.rows.length} 个 text·varchar·jsonb 列（0 命中的表/列不打印）===`);
  let totalHits = 0;
  const hitTables = [];
  for (const [table, columns] of byTable) {
    const parts = columns.map((c) => {
      const q = c === 'answer' ? c : c; // 仅保持可读
      return `select '${q.replace(/'/g, "''")}' as col, count(*)::int as hits from "${table}" where "${q}"::text like any($1)`;
    });
    const res = await client.query(
      `select col, hits from (${parts.join(' union all ')}) s where hits > 0 order by hits desc`,
      [patterns]
    );
    if (res.rows.length) {
      for (const r of res.rows) {
        console.log(`  ${table}.${r.col}: ${r.hits} 行命中`);
        totalHits += r.hits;
      }
      hitTables.push(table);
    }
  }
  if (totalHits === 0) {
    console.log('  （全表 text/varchar/jsonb 列命中数均为 0：无任何已删除路径残留引用）');
  }

  // 4) 重点关注的三张表：行数 + 命中详情
  console.log('\n=== 重点表核对 ===');
  for (const t of ['content_assets', 'resources', 'knowledge_base']) {
    const exists = await client.query(
      `select 1 from information_schema.tables where table_schema='public' and table_name=$1`,
      [t]
    );
    if (!exists.rows.length) {
      console.log(`  ${t}: 表不存在`);
      continue;
    }
    const cnt = await client.query(`select count(*)::int as n from "${t}"`);
    const colsT = byTable.get(t) || [];
    const hits = colsT.length
      ? await client.query(
          `select ${colsT
            .map((c) => `count(*) filter (where "${c}"::text like any($1)) as "${c}"`)
            .join(', ')} from "${t}"`,
          [patterns]
        )
      : { rows: [] };
    const hitCols = hits.rows[0]
      ? Object.entries(hits.rows[0]).filter(([, v]) => Number(v) > 0)
      : [];
    console.log(
      `  ${t}: ${cnt.rows[0].n} 行；命中 ${hitCols.length ? hitCols.map(([k, v]) => `${k}=${v}`).join(', ') : '无（0）'}`
    );
  }

  await client.end();
})().catch((e) => {
  console.error('扫描失败：', e.message);
  process.exit(1);
});
