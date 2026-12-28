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
 * 幂等：全部 IF NOT EXISTS，重复执行安全；不改任何数据。
 * 回滚：DROP INDEX IF EXISTS knowledge_base_question_trgm_idx;
 *       DROP INDEX IF EXISTS knowledge_base_answer_trgm_idx;
 *       DROP INDEX IF EXISTS knowledge_base_keywords_trgm_idx;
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

const DDL = [
  // 扩展（如果已有则 no-op；无权限会抛错，由下面的 try 捕获并提示）
  `CREATE EXTENSION IF NOT EXISTS pg_trgm`,
  `CREATE INDEX IF NOT EXISTS knowledge_base_question_trgm_idx
     ON knowledge_base USING gin (question gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS knowledge_base_answer_trgm_idx
     ON knowledge_base USING gin (answer gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS knowledge_base_keywords_trgm_idx
     ON knowledge_base USING gin (keywords gin_trgm_ops)`,
];

(async () => {
  console.log(`模式：${APPLY ? '执行（--apply）' : '预览（不写库）'}`);
  console.log(`库：${dbUrl.replace(/:\/\/[^@]+@/, '://***@')}`);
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
    `select indexname from pg_indexes where tablename = 'knowledge_base' order by indexname`
  );
  console.log('\nknowledge_base 现有索引：');
  for (const r of idx.rows) console.log('  -', r.indexname);
  await client.end();
})().catch((e) => {
  console.error('迁移异常：', e);
  process.exit(1);
});
