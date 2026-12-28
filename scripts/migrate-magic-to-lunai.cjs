#!/usr/bin/env node
/**
 * 品牌升级数据迁移：魔法超人 → 路耐
 *
 * 背景：魔法超人是路耐少年的前身，品牌升级后全站统一为「路耐 LUNAI」。
 *      代码层已改完，数据库里还有三类文本残留需要同步。
 *
 * 处理范围（刻意区分，不做无差别替换）：
 *   ✅ resources.title/summary/content/slug —— 系统内容资源，属品牌资产 → 改
 *   ✅ users.name                        —— 用户昵称，品牌前缀 → 改（保留后缀可辨识度）
 *   ✅ cover_images.user_name            —— users.name 的冗余快照 → 同步改
 *   ❌ contact_messages.name             —— 客户留言署名，属客户原始提交 → 不改
 *
 * 用法：
 *   node scripts/migrate-magic-to-lunai.cjs            # 预览（默认，不写库）
 *   node scripts/migrate-magic-to-lunai.cjs --apply    # 实际执行
 *   node scripts/migrate-magic-to-lunai.cjs --apply --yes  # 跳过确认
 *
 * 执行前会自动把受影响行备份到 scripts/backup/ 下。
 */
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const REPO = path.dirname(__dirname);
dotenv.config({ path: path.join(REPO, '.env.production') });

const APPLY = process.argv.includes('--apply');
const SKIP_CONFIRM = process.argv.includes('--yes');
const BACKUP_DIR = path.join(REPO, 'scripts', 'backup');

// 品牌名替换：只替换「魔法超人」这个前缀，保留后缀（如 1 / Agent / -智能助手）
const REBRAND = (s) =>
  typeof s === 'string' ? s.replace(/魔法超人/g, '路耐').replace(/小超人/g, '路耐') : s;

const SLUG_MAP = { 'magic-superman-agi-user-guide': 'lunai-agi-user-guide' };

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

  // ---------- 采集待改行 ----------
  const resRows = (
    await c.query(
      `SELECT id, title, slug, summary, content FROM resources
       WHERE title::text ILIKE '%魔法超人%' OR summary::text ILIKE '%魔法超人%'
          OR content::text ILIKE '%魔法超人%' OR slug::text ILIKE '%magic-superman%'`
    )
  ).rows;

  const userRows = (
    await c.query(
      `SELECT id, name FROM users WHERE name::text ILIKE '%魔法超人%' OR name::text ILIKE '%小超人%'`
    )
  ).rows;

  const coverRows = (
    await c.query(
      `SELECT id, user_id, user_name FROM cover_images
       WHERE user_name::text ILIKE '%魔法超人%' OR user_name::text ILIKE '%小超人%'`
    )
  ).rows;

  const msgRows = (
    await c.query(
      `SELECT id, name FROM contact_messages WHERE name::text ILIKE '%魔法超人%' OR name::text ILIKE '%小超人%'`
    )
  ).rows;

  console.log('=== 待迁移统计 ===');
  console.log(`resources（含品牌文案/slug）      ${resRows.length} 条`);
  console.log(`users.name（用户昵称）           ${userRows.length} 条`);
  console.log(`cover_images.user_name（快照）   ${coverRows.length} 条`);
  console.log(`contact_messages.name（客户留言）${msgRows.length} 条  ← 保留不动`);

  if (!resRows.length && !userRows.length && !coverRows.length) {
    console.log('\n✓ 无需迁移');
    await c.end();
    return;
  }

  // ---------- 预览变更 ----------
  console.log('\n=== 变更预览 ===');
  for (const r of resRows) {
    console.log(`  [resources] ${r.slug}`);
    console.log(`      title : ${r.title}`);
    console.log(`           → ${REBRAND(r.title)}`);
    console.log(`      slug  : ${r.slug}`);
    console.log(`           → ${SLUG_MAP[r.slug] ?? REBRAND(r.slug)}`);
  }
  for (const u of userRows) {
    console.log(`  [users] ${u.name} → ${REBRAND(u.name)}   (${u.id.slice(0, 8)})`);
  }
  for (const cv of coverRows) {
    console.log(`  [cover_images] ${cv.user_name} → ${REBRAND(cv.user_name)}`);
  }

  if (!APPLY) {
    console.log('\n（预览模式，未写库。确认后加 --apply 执行）');
    await c.end();
    return;
  }

  if (!SKIP_CONFIRM) {
    const readline = require('readline');
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const ans = await new Promise((r) =>
      rl.question('确认对生产库执行以上迁移？(yes/N) ', r)
    );
    rl.close();
    if (ans.trim().toLowerCase() !== 'yes') {
      console.log('已取消');
      await c.end();
      return;
    }
  }

  // ---------- 备份 ----------
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupFile = path.join(BACKUP_DIR, `magic-to-lunai-${stamp}.json`);
  fs.writeFileSync(
    backupFile,
    JSON.stringify({ resources: resRows, users: userRows, cover_images: coverRows }, null, 2),
    'utf-8'
  );
  console.log(`\n✓ 已备份 → ${backupFile}`);

  // ---------- 事务执行 ----------
  await c.query('BEGIN');
  try {
    for (const r of resRows) {
      await c.query(
        `UPDATE resources SET title=$1, summary=$2, content=$3, slug=$4, updated_at=now() WHERE id=$5`,
        [
          REBRAND(r.title),
          REBRAND(r.summary),
          REBRAND(r.content),
          SLUG_MAP[r.slug] ?? REBRAND(r.slug),
          r.id,
        ]
      );
    }
    for (const u of userRows) {
      await c.query(`UPDATE users SET name=$1, updated_at=now() WHERE id=$2`, [
        REBRAND(u.name),
        u.id,
      ]);
    }
    for (const cv of coverRows) {
      await c.query(`UPDATE cover_images SET user_name=$1 WHERE id=$2`, [
        REBRAND(cv.user_name),
        cv.id,
      ]);
    }
    await c.query('COMMIT');
    console.log('✓ 迁移已提交');
  } catch (e) {
    await c.query('ROLLBACK');
    console.error('✗ 迁移失败，已回滚：', e.message);
    await c.end();
    process.exit(1);
  }

  // ---------- 验证 ----------
  const left = await c.query(
    `SELECT
       (SELECT count(*)::int FROM resources WHERE title::text ILIKE '%魔法超人%' OR content::text ILIKE '%魔法超人%' OR summary::text ILIKE '%魔法超人%' OR slug::text ILIKE '%magic-superman%') AS res,
       (SELECT count(*)::int FROM users WHERE name::text ILIKE '%魔法超人%') AS usr,
       (SELECT count(*)::int FROM cover_images WHERE user_name::text ILIKE '%魔法超人%') AS cov,
       (SELECT count(*)::int FROM contact_messages WHERE name::text ILIKE '%魔法超人%') AS msg`
  );
  console.log('\n=== 迁移后校验 ===');
  console.log(left.rows[0], '（msg 为客户留言，按设计保留）');
  await c.end();
})();
