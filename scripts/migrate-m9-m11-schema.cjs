#!/usr/bin/env node
/**
 * 内容中台建表迁移（M1-3 排期模板 / M9 通知中心 / M11 数据导入）
 *
 * 建 5 张表：
 *   content_schedule_templates  排期周模板（自定义；内置模板在代码里）
 *   console_notifications       通知记录（站内 + 飞书推送结果，dedupe_key 唯一）
 *   console_settings            中台键值配置（飞书 webhook）
 *   content_metrics_daily       每日平台指标（stat_date + platform 唯一）
 *   import_batches              导入批次记录
 *
 * 幂等：全部 IF NOT EXISTS，重复执行安全；不修改、不删除任何既有数据。
 *
 * 用法：
 *   node scripts/migrate-m9-m11-schema.cjs            # 预览（不写库）
 *   node scripts/migrate-m9-m11-schema.cjs --apply    # 执行
 */
const dotenv = require('dotenv');
const path = require('path');
const { Client } = require('pg');

const REPO = path.dirname(__dirname);
dotenv.config({ path: path.join(REPO, '.env.production') });

const APPLY = process.argv.includes('--apply');

const DDL = [
  // ── M1-3 排期模板 ───────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS content_schedule_templates (
     id          varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     name        varchar(100) NOT NULL,
     slots       jsonb NOT NULL,
     note        text,
     created_by  varchar(36),
     created_at  timestamptz NOT NULL DEFAULT now(),
     updated_at  timestamptz
   )`,
  `CREATE INDEX IF NOT EXISTS content_schedule_templates_created_at_idx
     ON content_schedule_templates (created_at DESC)`,
  `DO $$ BEGIN
     ALTER TABLE content_schedule_templates ADD CONSTRAINT content_schedule_templates_created_by_users_id_fk
       FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  // ── M9 通知记录 ─────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS console_notifications (
     id             varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     kind           varchar(32) NOT NULL,
     level          varchar(16) NOT NULL DEFAULT 'info',
     title          varchar(200) NOT NULL,
     body           text,
     link           varchar(300),
     entry_id       varchar(36),
     dedupe_key     varchar(160) NOT NULL,
     feishu_status  varchar(16) NOT NULL DEFAULT 'skipped',
     feishu_error   text,
     read_at        timestamptz,
     created_at     timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS console_notifications_dedupe_key_unique
     ON console_notifications (dedupe_key)`,
  `CREATE INDEX IF NOT EXISTS console_notifications_created_at_idx
     ON console_notifications (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS console_notifications_kind_idx
     ON console_notifications (kind)`,

  // ── M9 中台配置 ─────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS console_settings (
     key         varchar(64) PRIMARY KEY,
     value       text,
     updated_by  varchar(36),
     updated_at  timestamptz NOT NULL DEFAULT now()
   )`,

  // ── M11 每日指标 ────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS content_metrics_daily (
     id           varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     stat_date    date NOT NULL,
     platform     varchar(32) NOT NULL,
     impressions  integer NOT NULL DEFAULT 0,
     views        integer NOT NULL DEFAULT 0,
     likes        integer NOT NULL DEFAULT 0,
     comments     integer NOT NULL DEFAULT 0,
     shares       integer NOT NULL DEFAULT 0,
     saves        integer NOT NULL DEFAULT 0,
     followers    integer NOT NULL DEFAULT 0,
     leads        integer NOT NULL DEFAULT 0,
     orders       integer NOT NULL DEFAULT 0,
     redemptions  integer NOT NULL DEFAULT 0,
     revenue      double precision NOT NULL DEFAULT 0,
     note         text,
     batch_id     varchar(36),
     created_by   varchar(36),
     created_at   timestamptz NOT NULL DEFAULT now(),
     updated_at   timestamptz
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS content_metrics_daily_date_platform_unique
     ON content_metrics_daily (stat_date, platform)`,
  `CREATE INDEX IF NOT EXISTS content_metrics_daily_date_idx
     ON content_metrics_daily (stat_date DESC)`,
  `CREATE INDEX IF NOT EXISTS content_metrics_daily_platform_idx
     ON content_metrics_daily (platform)`,

  // ── M11 导入批次 ────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS import_batches (
     id          varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     kind        varchar(32) NOT NULL DEFAULT 'metrics',
     filename    varchar(200),
     total_rows  integer NOT NULL DEFAULT 0,
     inserted    integer NOT NULL DEFAULT 0,
     updated     integer NOT NULL DEFAULT 0,
     failed      integer NOT NULL DEFAULT 0,
     errors      jsonb,
     created_by  varchar(36),
     created_at  timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS import_batches_created_at_idx
     ON import_batches (created_at DESC)`,
];

(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  console.log(`目标库：${(process.env.DATABASE_URL || '').replace(/:\/\/.*@/, '://***@').slice(0, 80)}`);
  console.log(`DDL 共 ${DDL.length} 条，模式：${APPLY ? '执行写库' : '仅预览'}\n`);

  if (!APPLY) {
    DDL.forEach((s, i) => console.log(`-- [${i + 1}] ${s.split('\n')[0]}`));
    console.log('\n（预览结束，未写库。加 --apply 执行）');
    await client.end();
    return;
  }

  await client.query('BEGIN');
  try {
    for (const s of DDL) await client.query(s);
    await client.query('COMMIT');
    console.log('✓ 迁移完成');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('✗ 迁移失败，已回滚：', e.message);
    process.exitCode = 1;
  }

  // 校验：列数 / 索引数
  const tables = [
    'content_schedule_templates',
    'console_notifications',
    'console_settings',
    'content_metrics_daily',
    'import_batches',
  ];
  for (const t of tables) {
    const cols = await client.query(
      `SELECT count(*)::int AS c FROM information_schema.columns WHERE table_name = $1`, [t]
    );
    const idx = await client.query(
      `SELECT count(*)::int AS c FROM pg_indexes WHERE tablename = $1`, [t]
    );
    console.log(`  ${t}: 列 ${cols.rows[0].c} / 索引 ${idx.rows[0].c}`);
  }
  await client.end();
})();
