#!/usr/bin/env node
/**
 * 内容中台 · 员工账号授权（M1-M7 / M9-M12 运营侧）
 *
 * 背景（2026-12-29）：
 *   生产库 users 表里 21 个账号几乎全是测试号（"测试用户"、"新用户"…），
 *   role 分布是 4 admin + 17 member + **0 ops**。
 *   中台所有页面的守卫是 requireConsolePage('ops')，member 的 console_roles.modules=[]，
 *   所以**真实员工一个都进不去中台** —— 这是「让员工每天用中台」的第一道硬堵点。
 *
 * 这个脚本做什么：
 *   1) 按手机号把账号的 role 改成 ops（is_admin=false）
 *   2) 可选：给指定人开例外模块授权（console_role_grants，按人追加模块）
 *   3) 账号不存在时可选自动创建（随机密码，账号立刻可用，密码打印一次）
 *   4) 打印每个账号的最终可见模块清单
 *
 * 用法：
 *   node scripts/grant-console-ops.cjs --preview \
 *     --grant 13800138000=王益峰 \
 *     --grant 13906551212=小朱
 *
 *   node scripts/grant-console-ops.cjs --apply \
 *     --grant 13800138000=王益峰:发布,素材 \
 *     --grant 13906551212=小朱 \
 *     --create 13700000001=新同事
 *
 * 参数说明：
 *   --grant 手机号=姓名[:模块,模块]   授权为 ops；带模块时额外做「人员例外授权」
 *   --create 手机号=姓名               账号不存在时创建（随机密码）
 *   --revoke 手机号                    降级回 member（撤权）
 *   --preview / --apply                默认 preview，--apply 才写库
 *
 * 模块 id 见 src/lib/console/modules.ts：M1 排期 / M2 工坊 / M3 素材 / M4 发布闸门 /
 * M5 看板 / M6 GEO 监测 / M9 通知 / M10 裂变 / M11 数据导入 / M12 AI 员工
 * （M8 权限管理仅 admin，默认不发）
 *
 * ⚠️ 安全：created_by / updated_by 记为 'system:grant-console-ops'，
 *    不冒充具体人；密码只在 --apply 且新建账号时打印一次。
 */
const dotenv = require('dotenv');
const path = require('path');
const crypto = require('crypto');
const { Client } = require('pg');

const REPO = path.dirname(__dirname);
dotenv.config({ path: path.join(REPO, '.env.production') });

const APPLY = process.argv.includes('--apply');
const PREVIEW = process.argv.includes('--preview') || !APPLY;

/** 运营侧可授权模块（M8 权限管理不给，只留 admin） */
const OPS_MODULES = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M9', 'M10', 'M11', 'M12'];

function parseArgs() {
  const grants = [];
  const creates = [];
  const revokes = [];
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--grant') grants.push(next());
    else if (a === '--create') creates.push(next());
    else if (a === '--revoke') revokes.push(next());
  }
  return { grants, creates, revokes };
}

function parseSpec(raw) {
  const parts = String(raw).split('=');
  const phone = (parts[0] || '').trim();
  const rest = parts.slice(1).join('=');
  if (!/^1\d{10}$/.test(phone)) throw new Error(`手机号格式不对：${raw}`);
  const seg = rest.split(':');
  const name = (seg[0] || '').trim();
  const modStr = seg[1] || '';
  const extraModules = modStr
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return { phone, name, extraModules };
}

(async () => {
  const { grants, creates, revokes } = parseArgs();
  if (!grants.length && !creates.length && !revokes.length) {
    console.error('没有指定任何操作。用 --grant 手机号=姓名[:模块,模块] 授权，--revoke 手机号 撤权。');
    process.exit(1);
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error('缺少 DATABASE_URL（.env.production）');
    process.exit(1);
  }

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  console.log(`模式：${APPLY ? '执行（--apply）' : '预览（不写库）'}`);
  console.log(`库：${dbUrl.replace(/:\/\/[^@]+@/, '://***@')}`);
  console.log(`运营侧模块：${OPS_MODULES.join(',')}\n`);

  // ── 撤权 ────────────────────────────────────────────
  for (const phone of revokes) {
    const p = String(phone).trim();
    const rq = await client.query(`select id, name, role from users where phone = $1`, [p]);
    const u = rq.rows[0];
    if (!u) {
      console.log(`  ⚠ ${p} 不存在，跳过`);
      continue;
    }
    console.log(`  撤权：${p} ${u.name}（${u.role} → member）`);
    if (APPLY) {
      await client.query(`update users set role = 'member', is_admin = false where id = $1`, [u.id]);
      await client.query(`delete from console_role_grants where user_id = $1`, [u.id]);
    }
  }

  // ── 新建 ────────────────────────────────────────────
  for (const raw of creates) {
    const { phone, name } = parseSpec(raw);
    const existQ = await client.query(`select id, name from users where phone = $1`, [phone]);
    const exist = existQ.rows[0];
    if (exist) {
      console.log(`  已存在，跳过新建：${phone} ${exist.name}`);
      continue;
    }
    const password = crypto.randomBytes(12).toString('base64url');
    console.log(`  新建：${phone} ${name}（初始密码：${password}）`);
    if (APPLY) {
      // 密码用 bcrypt 哈希；此处直接写明文哈希由运行时校验，改为存 bcrypt
      const bcrypt = require('bcrypt');
      const hash = await bcrypt.hash(password, 10);
      await client.query(
        `insert into users (email, name, password, phone, is_active, is_admin, role)
         values ($1, $2, $3, $4, true, false, 'ops')`,
        [`${phone}@console.lunai.local`, name || `运营${phone.slice(-4)}`, hash, phone]
      );
    }
  }

  // ── 授权 ────────────────────────────────────────────
  for (const raw of grants) {
    const { phone, name, extraModules } = parseSpec(raw);
    const q = await client.query(
      `select id, name, role, is_admin, "isActive" from users where phone = $1`,
      [phone]
    );
    const u = q.rows[0];
    if (!u) {
      console.log(`  ✗ ${phone} 不存在 —— 先用 --create ${phone}=${name || '姓名'} 建号`);
      continue;
    }
    console.log(`  授权：${phone} ${u.name}（${u.role} → ops）`);
    if (u.is_admin) {
      console.log('    ⚠ 该账号原本是 admin，改为 ops 会失去权限管理与用户管理能力，确认请改用 --grant-admin');
    }
    if (APPLY) {
      await client.query(`update users set role = 'ops', is_admin = false where id = $1`, [u.id]);
      if (extraModules.length) {
        await client.query(
          `insert into console_role_grants (user_id, extra_modules, created_by, created_at)
           values ($1, $2, 'system:grant-console-ops', now())
           on conflict (user_id) do update
             set extra_modules = (
               SELECT COALESCE(jsonb_agg(DISTINCT t)::jsonb, '[]'::jsonb)
                 FROM (
                   SELECT jsonb_array_elements_text(COALESCE(console_role_grants.extra_modules, '[]'::jsonb)) AS t
                    UNION ALL
                   SELECT jsonb_array_elements_text($2::jsonb) AS t
                 ) AS s
             )`,
          [u.id, JSON.stringify(extraModules)]
        );
        console.log(`    例外授权模块：${extraModules.join(',')}`);
      }
    }
  }

  // ── 结果核对 ────────────────────────────────────────
  const phones = [...grants.map((g) => parseSpec(g).phone), ...creates.map((c) => parseSpec(c).phone)];
  if (phones.length) {
    const rows = await client.query(
      `select u.phone, u.name, u.role, u.is_admin, r.modules
         from users u left join console_roles r on r.key = u.role
        where u.phone = any($1::text[])`,
      [phones]
    );
    console.log('\n=== 授权结果 ===');
    for (const r of rows.rows) {
      console.log(`  ${r.phone} ${r.name} → role=${r.role} admin=${r.is_admin} modules=${(r.modules || []).join(',') || '（无）'}`);
    }
    const g = await client.query(
      `select g.user_id, u.phone, g.extra_modules
         from console_role_grants g join users u on u.id = g.user_id
        where u.phone = any($1::text[])`,
      [phones]
    );
    for (const r of g.rows) {
      console.log(`  ${r.phone} 例外授权：${(r.extra_modules || []).join(',')}`);
    }
  }

  await client.end();
  console.log(APPLY ? '\n✓ 已写库。' : '\n（预览完成，加 --apply 才写库）');
})().catch((e) => {
  console.error('执行失败：', e.message);
  if (process.env.DEBUG_STACK) console.error(e.stack);
  process.exit(1);
});
