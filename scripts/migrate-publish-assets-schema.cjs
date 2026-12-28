#!/usr/bin/env node
/**
 * 内容中台建表迁移（M4 发布闸门 / M3 素材库）
 *
 * 建两张表：
 *   platform_accounts  平台账号绑定（只存账号 ID + 后台 URL，不存密码）
 *   content_assets     素材登记（上传落盘 / 外链登记 + 平铺分类字段）
 *
 * 幂等：全部 IF NOT EXISTS，重复执行安全；不修改、不删除任何既有数据。
 *
 * 用法：
 *   node scripts/migrate-publish-assets-schema.cjs            # 预览（不写库）
 *   node scripts/migrate-publish-assets-schema.cjs --apply    # 执行
 */
const dotenv = require('dotenv');
const path = require('path');
const { Client } = require('pg');

const REPO = path.dirname(__dirname);
dotenv.config({ path: path.join(REPO, '.env.production') });

const APPLY = process.argv.includes('--apply');

const DDL = [
  // ── M4 平台账号 ─────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS platform_accounts (
     id            varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     platform      varchar(32) NOT NULL,
     label         varchar(100) NOT NULL,
     account_id    varchar(120),
     publish_url   varchar(500),
     is_default    boolean NOT NULL DEFAULT false,
     note          text,
     created_by    varchar(36),
     created_at    timestamptz NOT NULL DEFAULT now(),
     updated_at    timestamptz
   )`,
  `CREATE INDEX IF NOT EXISTS platform_accounts_platform_idx
     ON platform_accounts (platform)`,
  `DO $$ BEGIN
     ALTER TABLE platform_accounts ADD CONSTRAINT platform_accounts_created_by_users_id_fk
       FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  // ── M3 素材登记 ─────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS content_assets (
     id            varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     kind          varchar(16) NOT NULL DEFAULT 'image',
     title         varchar(200) NOT NULL,
     url           varchar(1000),
     storage_key   varchar(200),
     mime          varchar(100),
     size_bytes    integer,
     width         integer,
     height        integer,
     product       varchar(64),
     color         varchar(32),
     scene         varchar(64),
     platform      varchar(32),
     tags          jsonb,
     note          text,
     created_by    varchar(36),
     created_at    timestamptz NOT NULL DEFAULT now(),
     updated_at    timestamptz
   )`,
  `CREATE INDEX IF NOT EXISTS content_assets_kind_idx
     ON content_assets (kind)`,
  `CREATE INDEX IF NOT EXISTS content_assets_created_at_idx
     ON content_assets (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS content_assets_product_idx
     ON content_assets (product)`,
  `DO $$ BEGIN
     ALTER TABLE content_assets ADD CONSTRAINT content_assets_created_by_users_id_fk
       FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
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

  // 校验：列数 / 索引数 / 外键数
  const tables = ['platform_accounts', 'content_assets'];
  for (const t of tables) {
    const cols = await client.query(
      `SELECT count(*)::int AS c FROM information_schema.columns WHERE table_name = $1`, [t]
    );
    const idx = await client.query(
      `SELECT count(*)::int AS c FROM pg_indexes WHERE tablename = $1`, [t]
    );
    const fk = await client.query(
      `SELECT count(*)::int AS c FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f'`, [t]
    );
    console.log(`  ${t}: 列 ${cols.rows[0].c} / 索引 ${idx.rows[0].c} / 外键 ${fk.rows[0].c}`);
  }
  await client.end();
})();
