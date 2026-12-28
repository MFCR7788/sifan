#!/usr/bin/env node
/**
 * knowledge_base 全文模糊检索索引迁移（pg_trgm GIN）
 *
 * 背景：/api/chat 的 searchKnowledgeBase 用 ILIKE '%kw%' 匹配 question / answer / keywords，
 *       %kw% 无法走 btree，全表顺序扫描；问法变多后每次对话都扫一遍全表。
 *
 * 方案：
 *   1) CREATE EXTENSION IF NOT EXISTS pg_trgm（RDS 一般允许；无权限则跳过并提示）
 *   2) 三个 GIN 索引（gin_trgm_ops）：
 *        knowledge_base_question_trgm_idx  ON knowledge_base (question gin_trgm_ops)
 *        knowledge_base_answer_trgm_idx    ON knowledge_base (answer gin_trgm_ops)
 *        knowledge_base_keywords_trgm_idx  ON knowledge_base (keywords gin_trgm_ops)
 *
 * 幂等：全部 IF NOT EXISTS，重复执行安全；不改任何数据（索引已存在时 CONCURRENTLY 为 no-op）。
 * 回滚：DROP INDEX IF EXISTS knowledge_base_question_trgm_idx;
 *       DROP INDEX IF EXISTS knowledge_base_answer_trgm_idx;
 *       DROP INDEX IF EXISTS knowledge_base_keywords_trgm_idx;
 *
 * 2026-12-29 评审整改（P2-7）：
 *   1) 建索引用 CREATE INDEX CONCURRENTLY：不阻塞写入（普通 CREATE INDEX 会持 SHARE 锁，
 *      建索引期间该表 INSERT/UPDATE/DELETE 全部排队）。CONCURRENTLY 不能放在事务块里 ——
 *      本脚本逐条 client.query 自动提交，没有 BEGIN/COMMIT，满足约束；若中途失败会留下
 *      INVALID 索引，重跑前先 `select indexrelid::regclass, indisvalid from pg_index ...`
 *      检查，INVALID 的用 DROP INDEX 清掉再重跑。
 *   2) 校验 .env.production 里 DATABASE_URL（本脚本连的）与 PGDATABASE_URL（应用实际用的）
 *      是否同一 host + 库名：不一致会「索引建在了另一个库」，应用依旧全表扫，直接中止。
 *
 * 用法：
 *   node scripts/migrate-trgm-indexes.cjs            # 预览（不写库）
 *   node scripts/migrate-trgm-indexes.cjs --apply    # 执行
 */
const dotenv = require('dotenv');
const path = require('path');
const { Client } = require('pg');

const REPO = path.dirname(__dirname);
dotenv.config({ path: path.join(REPO, '.env.production') });

const APPLY = process.argv.includes('--apply');
const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('缺少 DATABASE_URL（.env.production）');
  process.exit(1);
}

/** host + 库名（忽略口令/参数，只比「连的是不是同一个库」） */
function targetOf(url) {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || 5432}${u.pathname}`;
  } catch {
    return null;
  }
}
const appUrl = process.env.PGDATABASE_URL;
const scriptTarget = targetOf(dbUrl);
const appTarget = appUrl ? targetOf(appUrl) : null;
if (appUrl && scriptTarget && appTarget && scriptTarget !== appTarget) {
  console.error('✗ DATABASE_URL 与 PGDATABASE_URL 指向不同的库，中止（否则索引会建在应用没连的库上）：');
  console.error('  DATABASE_URL     →', scriptTarget);
  console.error('  PGDATABASE_URL   →', appTarget);
  process.exit(1);
}

const DDL = [
  // 扩展（如果已有则 no-op；无权限会抛错，由下面的 try 捕获并提示）
  `CREATE EXTENSION IF NOT EXISTS pg_trgm`,
  // 并发建索引：不阻塞 knowledge_base 读写（不能放在事务块里）
  `CREATE INDEX CONCURRENTLY IF NOT EXISTS knowledge_base_question_trgm_idx
     ON knowledge_base USING gin (question gin_trgm_ops)`,
  `CREATE INDEX CONCURRENTLY IF NOT EXISTS knowledge_base_answer_trgm_idx
     ON knowledge_base USING gin (answer gin_trgm_ops)`,
  `CREATE INDEX CONCURRENTLY IF NOT EXISTS knowledge_base_keywords_trgm_idx
     ON knowledge_base USING gin (keywords gin_trgm_ops)`,
];

(async () => {
  console.log(`模式：${APPLY ? '执行（--apply）' : '预览（不写库）'}`);
  console.log(`库：${dbUrl.replace(/:\/\/[^@]+@/, '://***@')}`);
  console.log(`目标：${scriptTarget || '(无法解析)'}；PGDATABASE_URL：${appUrl ? appTarget || '(无法解析)' : '(未配置，跳过一致性校验)'}`);
  if (appUrl && scriptTarget && appTarget && scriptTarget === appTarget) {
    console.log('✓ DATABASE_URL 与 PGDATABASE_URL 指向同一个库');
  }
  for (const sql of DDL) console.log('  -', sql.replace(/\s+/g, ' ').slice(0, 120));
  if (!APPLY) {
    console.log('\n预览完成；加 --apply 才会执行。');
    return;
  }
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  for (const sql of DDL) {
    try {
      await client.query(sql);
      console.log('✓', sql.replace(/\s+/g, ' ').slice(0, 90));
    } catch (err) {
      if (/pg_trgm/.test(sql) && /permission|must be owner|not supported/i.test(String(err.message))) {
        console.error('✗ pg_trgm 扩展不可用：', err.message);
        console.error('  → 需由 RDS 管理员创建扩展，或跳过本迁移（接口仍可工作，只是没有索引加速）。');
      } else {
        console.error('✗ 失败：', err.message);
        process.exitCode = 1;
      }
    }
  }
  const idx = await client.query(
    `select indexname, indexdef from pg_indexes where tablename = 'knowledge_base' order by indexname`
  );
  console.log('\nknowledge_base 现有索引：');
  for (const r of idx.rows) console.log('  -', r.indexname, /GIN|gin/.test(r.indexdef || '') ? '(GIN)' : '');
  // CONCURRENTLY 失败会留下 INVALID 索引（查询不会用它）：列出来提示清理后重跑
  const invalid = await client.query(
    `select c.relname as name from pg_index i
       join pg_class c on c.oid = i.indexrelid
       join pg_class t on t.oid = i.indrelid
      where t.relname = 'knowledge_base' and not i.indisvalid`
  );
  if (invalid.rows.length) {
    console.error('⚠ 存在 INVALID 索引（并发建索引中途失败会留下这种，查询不会使用）：');
    for (const r of invalid.rows) console.error('  -', r.name, `→ DROP INDEX IF EXISTS ${r.name}; 后重跑 --apply`);
    process.exitCode = 1;
  }
  await client.end();
})().catch((e) => {
  console.error('迁移异常：', e);
  process.exit(1);
});
