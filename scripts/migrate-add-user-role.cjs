#!/usr/bin/env node
/**
 * 用户角色字段迁移（权限模型最小可用版）
 *
 *   1) users 增加 role varchar(20) NOT NULL DEFAULT 'member'
 *   2) 回填：is_admin = true → role = 'admin'
 *   3) 建索引 users_role_idx
 *
 * 幂等：重复执行安全（IF NOT EXISTS / 覆盖回填）。
 *
 * 用法：
 *   node scripts/migrate-add-user-role.cjs           # 预览（默认，不写库）
 *   node scripts/migrate-add-user-role.cjs --apply   # 实际执行
 *   node scripts/migrate-add-user-role.cjs --apply --yes  # 跳过确认
 *
 * 执行前会把 users 的 id / name / phone / is_admin 备份到 scripts/backup/。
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

  // ---------- 现状 ----------
  const hasRole = (
    await c.query(
      `SELECT COUNT(*)::int AS n FROM information_schema.columns
       WHERE table_name = 'users' AND column_name = 'role'`
    )
  ).rows[0].n > 0;

  const admins = (
    await c.query(`SELECT id, name, phone, is_admin FROM users ORDER BY created_at ASC`)
  ).rows;

  const adminCount = admins.filter((u) => u.is_admin).length;

  console.log('=== 现状 ===');
  console.log(`users.role 列：${hasRole ? '已存在' : '不存在（将新增）'}`);
  console.log(`用户总数：${admins.length}`);
  console.log(`is_admin = true：${adminCount} 人`);
  for (const u of admins) {
    console.log(
      `  ${u.is_admin ? '[管理员]' : '        '} ${u.name}  ${u.phone}`
    );
  }

  if (!APPLY) {
    console.log('\n（预览模式，未写库。加 --apply 才会执行）');
    await c.end();
    return;
  }

  // ---------- 备份 ----------
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupFile = path.join(BACKUP_DIR, `users-before-role-${stamp}.json`);
  fs.writeFileSync(
    backupFile,
    JSON.stringify({ takenAt: new Date().toISOString(), rows: admins }, null, 2),
    'utf-8'
  );
  console.log(`\n✓ 已备份 users（${admins.length} 行）→ ${backupFile}`);

  if (!SKIP_CONFIRM) {
    console.log('\n即将执行：ALTER TABLE users ADD COLUMN role ... / 回填 / 建索引');
    const readline = require('readline').createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const ok = await new Promise((resolve) =>
      readline.question('确认执行？(yes/NO) ', (a) => {
        readline.close();
        resolve(a.trim().toLowerCase() === 'yes');
      })
    );
    if (!ok) {
      console.log('已取消');
      await c.end();
      return;
    }
  }

  // ---------- DDL ----------
  await c.query(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS role varchar(20) NOT NULL DEFAULT 'member'`
  );
  console.log("✓ 列 users.role 就绪（默认 'member'）");

  const backfilled = await c.query(
    `UPDATE users SET role = 'admin' WHERE is_admin = true AND role <> 'admin'`
  );
  console.log(`✓ 回填 is_admin → role='admin'：${backfilled.rowCount} 行`);

  await c.query(`CREATE INDEX IF NOT EXISTS users_role_idx ON users (role)`);
  console.log('✓ 索引 users_role_idx 就绪');

  // ---------- 校验 ----------
  const after = (
    await c.query(`SELECT role, COUNT(*)::int AS n FROM users GROUP BY role ORDER BY role`)
  ).rows;
  console.log('\n=== 迁移后分布 ===');
  for (const r of after) console.log(`  ${r.role}: ${r.n} 人`);

  const adminRole = (
    await c.query(
      `SELECT COUNT(*)::int AS n FROM users WHERE is_admin = true AND role <> 'admin'`
    )
  ).rows[0].n;
  if (adminRole > 0) {
    console.error(`✗ 有 ${adminRole} 个 is_admin 用户的 role 不是 admin`);
    await c.end();
    process.exit(1);
  }
  console.log('\n✓ 迁移完成且校验通过');

  await c.end();
})().catch(async (e) => {
  console.error('✗ 迁移失败:', e.message);
  process.exit(1);
});
