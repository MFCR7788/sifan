#!/usr/bin/env node
/**
 * 内容中台建表迁移（M1 内容排期 / M2 内容工坊）
 *
 * 建三张表：
 *   content_topics    周主题（周一 → 主题名 + 角度 + 主推）
 *   content_masters   母版（钩子 / 关键数据 / 场景 / FAQ / 品牌锚点 / 正文 / GEO 分）
 *   content_entries   内容条目（母版 × 平台，排期时间 + 状态机 + GEO 分）
 *
 * 幂等：全部 IF NOT EXISTS，重复执行安全；不修改、不删除任何既有数据。
 *
 * 用法：
 *   node scripts/migrate-content-schema.cjs            # 预览（不写库）
 *   node scripts/migrate-content-schema.cjs --apply    # 执行
 */
const dotenv = require('dotenv');
const path = require('path');
const { Client } = require('pg');

const REPO = path.dirname(__dirname);
dotenv.config({ path: path.join(REPO, '.env.production') });

const APPLY = process.argv.includes('--apply');

const DDL = [
  // ── 周主题 ──────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS content_topics (
     id            varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     week_start    date,
     title         varchar(128) NOT NULL,
     angle         text,
     main_product  varchar(128),
     coupon_tier   varchar(32),
     is_active     boolean NOT NULL DEFAULT true,
     created_by    varchar(36),
     created_at    timestamptz NOT NULL DEFAULT now(),
     updated_at    timestamptz
   )`,
  `CREATE INDEX IF NOT EXISTS content_topics_week_start_idx
     ON content_topics (week_start)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS content_topics_week_start_unique
     ON content_topics (week_start)`,
  `DO $$ BEGIN
     ALTER TABLE content_topics ADD CONSTRAINT content_topics_created_by_users_id_fk
       FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  // ── 母版 ────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS content_masters (
     id            varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     brand         varchar(32) NOT NULL DEFAULT 'lunai',
     title         varchar(200) NOT NULL,
     hook          text,
     key_data      jsonb,
     scenarios     jsonb,
     faqs          jsonb,
     brand_anchors jsonb,
     body          text,
     topic_id      varchar(36),
     product_sku   varchar(64),
     status        varchar(20) NOT NULL DEFAULT 'draft',
     geo_score     integer,
     geo_detail    jsonb,
     geo_checked_at timestamptz,
     created_by    varchar(36),
     created_at    timestamptz NOT NULL DEFAULT now(),
     updated_at    timestamptz
   )`,
  `CREATE INDEX IF NOT EXISTS content_masters_status_idx
     ON content_masters (status)`,
  `CREATE INDEX IF NOT EXISTS content_masters_topic_id_idx
     ON content_masters (topic_id)`,
  `CREATE INDEX IF NOT EXISTS content_masters_created_at_idx
     ON content_masters (created_at DESC)`,
  `DO $$ BEGIN
     ALTER TABLE content_masters ADD CONSTRAINT content_masters_topic_id_content_topics_id_fk
       FOREIGN KEY (topic_id) REFERENCES content_topics(id) ON DELETE SET NULL;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `DO $$ BEGIN
     ALTER TABLE content_masters ADD CONSTRAINT content_masters_created_by_users_id_fk
       FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  // ── 内容条目（母版 × 平台 + 排期）──────────────────────
  `CREATE TABLE IF NOT EXISTS content_entries (
     id            varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     master_id     varchar(36) NOT NULL,
     platform      varchar(32) NOT NULL,
     title         varchar(200),
     body          text,
     hashtags      jsonb,
     media_ids     jsonb,
     coupon_tier   varchar(32),
     status        varchar(24) NOT NULL DEFAULT 'draft',
     planned_at    timestamptz,
     published_at  timestamptz,
     published_url varchar(500),
     geo_score     integer,
     geo_detail    jsonb,
     geo_checked_at timestamptz,
     owner_id      varchar(36),
     notes         text,
     created_by    varchar(36),
     created_at    timestamptz NOT NULL DEFAULT now(),
     updated_at    timestamptz
   )`,
  `CREATE INDEX IF NOT EXISTS content_entries_master_id_idx
     ON content_entries (master_id)`,
  `CREATE INDEX IF NOT EXISTS content_entries_platform_planned_at_idx
     ON content_entries (platform, planned_at)`,
  `CREATE INDEX IF NOT EXISTS content_entries_planned_at_idx
     ON content_entries (planned_at)`,
  `CREATE INDEX IF NOT EXISTS content_entries_status_idx
     ON content_entries (status)`,
  `DO $$ BEGIN
     ALTER TABLE content_entries ADD CONSTRAINT content_entries_master_id_content_masters_id_fk
       FOREIGN KEY (master_id) REFERENCES content_masters(id) ON DELETE CASCADE;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `DO $$ BEGIN
     ALTER TABLE content_entries ADD CONSTRAINT content_entries_owner_id_users_id_fk
       FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
  `DO $$ BEGIN
     ALTER TABLE content_entries ADD CONSTRAINT content_entries_created_by_users_id_fk
       FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
];

(async () => {
  if (!process.env.DATABASE_URL) {
    console.error('✗ 未读到 DATABASE_URL（.env.production）');
    process.exit(1);
  }
  const c = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  await c.connect();

  console.log('▸ 目标库：', process.env.DATABASE_URL.replace(/:[^:@/]+@/, ':***@'));

  // 现状
  const before = await c.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema='public'
        AND table_name IN ('content_topics','content_masters','content_entries')
      ORDER BY table_name`
  );
  console.log('▸ 已存在表：', before.rows.map((r) => r.table_name).join(', ') || '（无）');

  if (!APPLY) {
    console.log('\n[预览] 将执行 %d 条 DDL（--apply 才写库）：\n', DDL.length);
    DDL.forEach((s, i) => console.log(`  ${String(i + 1).padStart(2)}. ${s.split('\n')[0]}`));
    console.log('\n✓ 预览完成，未写库');
    await c.end();
    return;
  }

  for (let i = 0; i < DDL.length; i++) {
    try {
      await c.query(DDL[i]);
    } catch (e) {
      console.error(`✗ 第 ${i + 1} 条失败：`, e.message);
      console.error(DDL[i]);
      await c.end();
      process.exit(1);
    }
  }
  console.log(`✓ ${DDL.length} 条 DDL 执行完成`);

  // 校验
  const cols = await c.query(
    `SELECT table_name, COUNT(*)::int AS n
       FROM information_schema.columns
      WHERE table_schema='public'
        AND table_name IN ('content_topics','content_masters','content_entries')
      GROUP BY table_name ORDER BY table_name`
  );
  const idx = await c.query(
    `SELECT COUNT(*)::int AS n FROM pg_indexes
      WHERE schemaname='public'
        AND tablename IN ('content_topics','content_masters','content_entries')`
  );
  const fks = await c.query(
    `SELECT COUNT(*)::int AS n FROM information_schema.table_constraints
      WHERE constraint_schema='public' AND constraint_type='FOREIGN KEY'
        AND table_name IN ('content_topics','content_masters','content_entries')`
  );
  console.log('▸ 列数：', cols.rows.map((r) => `${r.table_name}=${r.n}`).join(' · '));
  console.log(`▸ 索引：${idx.rows[0].n} 个 · 外键：${fks.rows[0].n} 个`);

  await c.end();
})();
