#!/usr/bin/env node
/**
 * 内容中台建表迁移（第二轮：M8 权限 / M10 裂变 / M6 GEO 探测 / M2 变量 / M3 素材包）
 *
 * 建 10 张表：
 *   console_roles            角色（内置三角色入库，可自定义）
 *   console_role_grants      人员例外授权（按人追加模块）
 *   console_audit_logs       权限 / 配置变更审计
 *   platform_templates       平台模板配置（标题/正文/标签上限，M2 适配引擎读）
 *   brand_variables          品牌变量库（{{key}} 占位符）
 *   asset_packs              素材包
 *   referral_links           裂变分享短链
 *   referral_events          裂变访问事件
 *   geo_keywords             GEO 问法关键词库
 *   geo_probes               GEO 每日探测结果
 *
 * 并做三组幂等种子：内置角色模块清单、品牌变量默认值、GEO 默认问法。
 * 幂等：全部 IF NOT EXISTS / ON CONFLICT DO NOTHING，重复执行安全。
 *
 * 用法：
 *   node scripts/migrate-console-full-schema.cjs            # 预览
 *   node scripts/migrate-console-full-schema.cjs --apply    # 执行
 */
const dotenv = require('dotenv');
const path = require('path');
const { Client } = require('pg');

const REPO = path.dirname(__dirname);
dotenv.config({ path: path.join(REPO, '.env.production') });
const APPLY = process.argv.includes('--apply');

/** 与 src/lib/console/modules.ts 一致的模块 id 全集 */
const ALL_MODULES = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M8', 'M9', 'M10', 'M11'];
const OPS_MODULES = ALL_MODULES.filter((m) => m !== 'M8');

const DDL = [
  // ── M8 角色 ────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS console_roles (
     id           varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     key          varchar(20) NOT NULL,
     name         varchar(64) NOT NULL,
     description  text,
     level        integer NOT NULL DEFAULT 2,
     modules      jsonb NOT NULL,
     is_system    boolean NOT NULL DEFAULT false,
     created_at   timestamptz NOT NULL DEFAULT now(),
     updated_at   timestamptz
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS console_roles_key_unique ON console_roles (key)`,

  // ── M8 人员例外授权 ─────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS console_role_grants (
     user_id        varchar(36) PRIMARY KEY,
     extra_modules  jsonb NOT NULL,
     note           text,
     updated_by     varchar(36),
     updated_at     timestamptz NOT NULL DEFAULT now()
   )`,

  // ── M8 审计 ────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS console_audit_logs (
     id          varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     actor_id    varchar(36),
     actor_name  varchar(100),
     action      varchar(64) NOT NULL,
     target      varchar(200),
     before      jsonb,
     after       jsonb,
     created_at  timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS console_audit_logs_created_at_idx
     ON console_audit_logs (created_at DESC)`,

  // ── M8 平台模板配置 ─────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS platform_templates (
     platform     varchar(32) PRIMARY KEY,
     title_max    integer,
     body_max     integer,
     hashtag_max  integer,
     image_spec   varchar(200),
     notes        text,
     updated_by   varchar(36),
     updated_at   timestamptz NOT NULL DEFAULT now()
   )`,

  // ── M2-8 品牌变量 ────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS brand_variables (
     key         varchar(64) PRIMARY KEY,
     label       varchar(100) NOT NULL,
     value       text NOT NULL,
     category    varchar(40) NOT NULL DEFAULT '通用',
     sort        integer NOT NULL DEFAULT 0,
     updated_by  varchar(36),
     updated_at  timestamptz NOT NULL DEFAULT now()
   )`,

  // ── M3 素材包 ───────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS asset_packs (
     id           varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     name         varchar(100) NOT NULL,
     description  text,
     asset_ids    jsonb NOT NULL,
     created_by   varchar(36),
     created_at   timestamptz NOT NULL DEFAULT now(),
     updated_at   timestamptz
   )`,
  `CREATE INDEX IF NOT EXISTS asset_packs_created_at_idx
     ON asset_packs (created_at DESC)`,

  // ── M10 裂变短链 ─────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS referral_links (
     id          varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     code        varchar(16) NOT NULL,
     entry_id    varchar(36),
     platform    varchar(32),
     channel     varchar(32) NOT NULL DEFAULT 'staff',
     title       varchar(200) NOT NULL,
     target_url  varchar(500) NOT NULL,
     created_by  varchar(36),
     created_at  timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS referral_links_code_unique ON referral_links (code)`,
  `CREATE INDEX IF NOT EXISTS referral_links_created_at_idx
     ON referral_links (created_at DESC)`,

  // ── M10 裂变事件 ─────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS referral_events (
     id           varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     link_id      varchar(36) NOT NULL,
     visitor_key  varchar(64),
     ua           varchar(300),
     referer      varchar(300),
     created_at   timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS referral_events_link_id_idx ON referral_events (link_id)`,
  `CREATE INDEX IF NOT EXISTS referral_events_created_at_idx
     ON referral_events (created_at DESC)`,
  `DO $$ BEGIN
     ALTER TABLE referral_events ADD CONSTRAINT referral_events_link_id_referral_links_id_fk
       FOREIGN KEY (link_id) REFERENCES referral_links(id) ON DELETE CASCADE;
   EXCEPTION WHEN duplicate_object THEN NULL; END $$`,

  // ── M6 关键词库 ──────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS geo_keywords (
     id          varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     keyword     varchar(200) NOT NULL,
     category    varchar(40) NOT NULL DEFAULT '品类词',
     weight      integer NOT NULL DEFAULT 1,
     is_active   boolean NOT NULL DEFAULT true,
     created_by  varchar(36),
     created_at  timestamptz NOT NULL DEFAULT now(),
     updated_at  timestamptz
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS geo_keywords_keyword_unique ON geo_keywords (keyword)`,

  // ── M6 探测结果 ──────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS geo_probes (
     id           varchar(36) DEFAULT gen_random_uuid() PRIMARY KEY,
     run_id       varchar(36) NOT NULL,
     run_date     date NOT NULL,
     keyword      varchar(200) NOT NULL,
     platform     varchar(32) NOT NULL,
     model        varchar(64),
     answer       text,
     cited        boolean NOT NULL DEFAULT false,
     competitors  jsonb,
     confused     boolean NOT NULL DEFAULT false,
     latency_ms   integer,
     created_at   timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS geo_probes_run_date_idx ON geo_probes (run_date DESC)`,
  `CREATE INDEX IF NOT EXISTS geo_probes_keyword_idx ON geo_probes (keyword)`,
];

const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
const j = (arr) => `${q(JSON.stringify(arr))}::jsonb`;

const SEEDS = [
  // 内置三角色（若已存在不覆盖，避免冲掉管理员改过的配置）
  `INSERT INTO console_roles (key, name, description, level, modules, is_system) VALUES
     ('admin',  '管理员', '全量访问，含权限管理与用户管理', 3, ${j(ALL_MODULES)}, true),
     ('ops',    '运营',   '内容与资源运营：排期 / 工坊 / 素材 / 发布 / 看板 / GEO / 导入 / 通知 / 裂变', 2, ${j(OPS_MODULES)}, true),
     ('member', '会员',   '工作台营销工具与个人中心，不进内容中台', 1, ${j([])}, true)
   ON CONFLICT (key) DO NOTHING`,

  // 品牌变量默认值（路耐官方口径，可在 /console/permissions 或工坊里改）
  `INSERT INTO brand_variables (key, label, value, category, sort) VALUES
     ('waterproof',  '防水指数',       '10000mm 静水压',            '产品参数', 10),
     ('colors',      '配色数',         '4 色（雾灰 / 云白 / 松绿 / 岩黑）', '产品参数', 20),
     ('coupon',      '团购券档位',     '4 档：9.9 体验券 / 39 洗护券 / 199 换新券 / 999 家庭年卡', '促销', 30),
     ('brand',       '品牌名',         '路耐 LUNAI',                '品牌', 40),
     ('brand_desc',  '品牌一句话',     '路耐户外 · 轻量山系冲锋衣，通勤与山野同一件', '品牌', 50),
     ('store',       '门店地址',       '杭州市滨江区滨康路 188 号春风集团 6 幢 1 楼路耐', '门店', 60),
     ('hotline',     '加盟热线',       '400-0678-558',              '门店', 70),
     ('sku_prefix',  'SKU 前缀',       'LN-',                       '产品参数', 80)
   ON CONFLICT (key) DO NOTHING`,

  // GEO 默认问法（10 条，对应 v2.0 的「10 问」）
  `INSERT INTO geo_keywords (keyword, category, weight) VALUES
     ('路耐户外冲锋衣怎么样',           '品牌词', 3),
     ('路耐 LUNAI 是什么品牌',          '品牌词', 3),
     ('路耐冲锋衣值得买吗',             '品牌词', 2),
     ('国产冲锋衣品牌推荐',             '品类词', 2),
     ('10000mm 防水冲锋衣有哪些',       '品类词', 2),
     ('通勤能穿的冲锋衣推荐',           '品类词', 2),
     ('户外冲锋衣怎么选',               '品类词', 1),
     ('冲锋衣加盟代理需要多少钱',       '加盟词', 2),
     ('路耐户外加盟怎么样',             '加盟词', 3),
     ('轻量冲锋衣和普通冲锋衣的区别',   '品类词', 1)
   ON CONFLICT (keyword) DO NOTHING`,
];

(async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  console.log(`目标库：${(process.env.DATABASE_URL || '').replace(/:\/\/.*@/, '://***@').slice(0, 80)}`);
  console.log(`DDL ${DDL.length} 条 / 种子 ${SEEDS.length} 组，模式：${APPLY ? '执行写库' : '仅预览'}\n`);

  if (!APPLY) {
    DDL.forEach((s, i) => console.log(`-- [${i + 1}] ${s.split('\n')[0]}`));
    console.log('\n（预览结束，未写库。加 --apply 执行）');
    await client.end();
    return;
  }

  await client.query('BEGIN');
  try {
    for (const s of DDL) await client.query(s);
    for (const s of SEEDS) await client.query(s);
    await client.query('COMMIT');
    console.log('✓ 迁移完成（含种子）');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('✗ 迁移失败，已回滚：', e.message);
    process.exitCode = 1;
  }

  const tables = [
    'console_roles', 'console_role_grants', 'console_audit_logs', 'platform_templates',
    'brand_variables', 'asset_packs', 'referral_links', 'referral_events',
    'geo_keywords', 'geo_probes',
  ];
  for (const t of tables) {
    const cols = await client.query(
      `SELECT count(*)::int AS c FROM information_schema.columns WHERE table_name = $1`, [t]
    );
    const idx = await client.query(
      `SELECT count(*)::int AS c FROM pg_indexes WHERE tablename = $1`, [t]
    );
    const rows = await client.query(`SELECT count(*)::int AS c FROM ${t}`);
    console.log(`  ${t}: 列 ${cols.rows[0].c} / 索引 ${idx.rows[0].c} / 行 ${rows.rows[0].c}`);
  }
  await client.end();
})();
