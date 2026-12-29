#!/usr/bin/env node
/**
 * AI 员工建表迁移（M12）
 *
 * 建 2 张表：
 *   ai_review_items    待审队列（AI 员工每天的产出，等 BOSS 审核；审核通过才落正式内容库）
 *   ai_daily_reports   每日日报（每天一行，report_date 唯一，同日重跑覆盖）
 *
 * 幂等：全部 IF NOT EXISTS，重复执行安全；不修改、不删除任何既有数据。
 *
 * 用法：
 *   node scripts/migrate-ai-worker-schema.cjs            # 预览（不写库）
 *   node scripts/migrate-ai-worker-schema.cjs --apply    # 执行
 *
 * 回滚（会丢数据，仅在确需回退时手工执行）：
 *   DROP TABLE IF EXISTS ai_review_items;
 *   DROP TABLE IF EXISTS ai_daily_reports;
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
  // ── 待审队列 ─────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS ai_review_items (
     id            varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     run_date      date NOT NULL,
     source_type   varchar(32) NOT NULL,
     source_ref    varchar(200),
     source_note   text,
     title         varchar(200) NOT NULL,
     payload       jsonb,
     geo_score     integer,
     geo_detail    jsonb,
     fact_issues   jsonb,
     status        varchar(16) DEFAULT 'pending' NOT NULL,
     reviewed_by   varchar(36),
     reviewed_at   timestamptz,
     review_note   text,
     applied_refs  jsonb,
     created_at    timestamptz DEFAULT now() NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS ai_review_items_run_date_idx
     ON ai_review_items (run_date DESC)`,
  `CREATE INDEX IF NOT EXISTS ai_review_items_status_idx
     ON ai_review_items (status)`,
  `CREATE INDEX IF NOT EXISTS ai_review_items_created_at_idx
     ON ai_review_items (created_at DESC)`,

  // ── 每日日报 ─────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS ai_daily_reports (
     id            varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     report_date   date NOT NULL,
     summary       text,
     metrics       jsonb,
     detail        jsonb,
     notified      boolean DEFAULT false NOT NULL,
     created_at    timestamptz DEFAULT now() NOT NULL
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS ai_daily_reports_report_date_unique
     ON ai_daily_reports (report_date)`,
];

/**
 * 角色模块授权：把 M12（AI 员工）加进 ops 角色
 *
 * 为什么需要：console_roles.modules 是库里存的 JSON 数组，加了新模块后
 * **存量角色不会自动获得权限** —— ops 员工点「AI 员工」会被 requireOps 的
 * 模块级校验拦下（403「当前角色未开通该模块权限」）。
 * 管理员角色是 isSuper（resolveAccess 直接给全量模块），不需要改。
 */
const ROLE_GRANTS = [
  // ops：加 M12（页面守卫 + 接口模块校验都靠它）
  `UPDATE console_roles
      SET modules = (
            SELECT COALESCE(jsonb_agg(DISTINCT t)::jsonb, '[]'::jsonb)
              FROM (
                SELECT jsonb_array_elements_text(COALESCE(modules, '[]'::jsonb)) AS t
                 UNION ALL
                SELECT 'M12'::text
              ) AS s
          )
      WHERE key = 'ops'
        AND NOT (COALESCE(modules, '[]'::jsonb) @> '["M12"]')`,
  // admin：同步显示（运行时它靠 isSuper 拿全量，但清单要一致才便于核对）
  `UPDATE console_roles
      SET modules = (
            SELECT COALESCE(jsonb_agg(DISTINCT t)::jsonb, '[]'::jsonb)
              FROM (
                SELECT jsonb_array_elements_text(COALESCE(modules, '[]'::jsonb)) AS t
                 UNION ALL
                SELECT 'M12'::text
              ) AS s
          )
      WHERE key = 'admin'
        AND NOT (COALESCE(modules, '[]'::jsonb) @> '["M12"]')`,
];

(async () => {
  console.log(`模式：${APPLY ? '执行（--apply）' : '预览（不写库）'}`);
  console.log(`库：${dbUrl.replace(/:\/\/[^@]+@/, '://***@')}`);
  for (const sql of DDL) console.log('  -', sql.replace(/\s+/g, ' ').slice(0, 110));
  if (!APPLY) {
    console.log('\n预览完成；加 --apply 才会执行。');
    return;
  }

  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  for (const sql of DDL) {
    try {
      await client.query(sql);
      console.log('✓', sql.replace(/\s+/g, ' ').slice(0, 80));
    } catch (err) {
      console.error('✗ 失败：', err.message);
      process.exitCode = 1;
    }
  }

  for (const sql of ROLE_GRANTS) {
    try {
      const r = await client.query(sql);
      console.log('✓ 角色已获得 M12 模块（影响行数 ' + r.rowCount + '）');
    } catch (err) {
      console.error('✗ 角色授权失败：', err.message);
      process.exitCode = 1;
    }
  }

  const roles = await client.query(`select key, name, modules from console_roles order by key`);
  console.log('\n角色模块清单：');
  for (const r of roles.rows) {
    console.log(`  - ${r.key}（${r.name}）：${(r.modules || []).join(',')}`);
  }

  const tables = await client.query(
    `select table_name from information_schema.tables
      where table_schema='public' and table_name like 'ai_%' order by table_name`
  );
  console.log('\nAI 员工相关表：');
  for (const r of tables.rows) {
    const cnt = await client.query(`select count(*)::int as n from "${r.table_name}"`);
    console.log(`  - ${r.table_name}（${cnt.rows[0].n} 行）`);
  }
  await client.end();
})().catch((e) => {
  console.error('迁移异常：', e);
  process.exit(1);
});
