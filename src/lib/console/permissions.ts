/**
 * M8 权限管理 · 数据层 + 权限解析
 *
 * 模型：角色（role）× 模块（module）× 平台（platform，通过平台模板 / 账号约束）
 *
 *   console_roles         角色表：key / name / level(1-3) / modules(M1,M2…) / isSystem
 *   console_role_grants   人员例外授权：按人追加模块（不改角色）
 *   console_audit_logs    变更审计：旧值 / 新值快照
 *   platform_templates    平台模板：标题 / 正文 / 标签上限，M2 适配引擎读
 *
 * 解析优先级：admin（isSuper）→ 全部模块；否则 role.modules ∪ grant.extraModules。
 * 内置三角色的默认模块写在 DEFAULT_ROLE_MODULES（库表缺数据时兜底，避免锁死）。
 */

import { getDb } from '@/storage/database';
import { desc, eq, sql } from 'drizzle-orm';
import {
  consoleRoles,
  consoleRoleGrants,
  consoleAuditLogs,
  platformTemplates,
  users,
  type ConsoleRole,
} from '@/storage/database/shared/schema';
import { PLATFORMS } from './platforms';
import { ALL_MODULES, BUILTIN, moduleAllowed, type AccessInfo } from './access';
import { invalidateAuthCache } from '@/lib/auth-cache';

export { ALL_MODULES, moduleAllowed, type AccessInfo };

/** 角色表短缓存（30s），避免每个接口都查一次角色表；写操作会主动清缓存 */
let roleCache: { at: number; map: Map<string, { name: string; level: number; modules: string[] }> } | null =
  null;
const ROLE_TTL = 30_000;

export function invalidateRoleCache() {
  roleCache = null;
  // 角色表变了：所有人的「用户 + 权限」短缓存一起失效
  invalidateAuthCache();
}

async function loadRoleMap() {
  if (roleCache && Date.now() - roleCache.at < ROLE_TTL) return roleCache.map;
  const map = new Map<string, { name: string; level: number; modules: string[] }>();
  // 内置先塞（兜底）
  for (const [k, v] of Object.entries(BUILTIN)) map.set(k, { ...v, modules: [...v.modules] });
  try {
    const db = await getDb();
    const rows = await db.select().from(consoleRoles);
    for (const r of rows) {
      map.set(r.key, {
        name: r.name,
        level: Number(r.level) || 1,
        modules: Array.isArray(r.modules) ? r.modules.filter((m) => ALL_MODULES.includes(m)) : [],
      });
    }
  } catch (err) {
    console.error('[permissions] 角色表读取失败，使用内置默认', err);
  }
  roleCache = { at: Date.now(), map };
  return map;
}

/**
 * 解析一个用户的访问权限
 * @param roleKey  users.role 原始值（可能是内置或自定义角色键）
 * @param isAdminFlag  users.is_admin 布尔（兼容保留）
 */
export async function resolveAccess(
  roleKey: string | null | undefined,
  isAdminFlag?: boolean | null,
  userId?: string | null
): Promise<AccessInfo> {
  const key = (roleKey || 'member').trim() || 'member';
  const map = await loadRoleMap();
  const def = map.get(key) ?? BUILTIN.member;
  const superAdmin = key === 'admin' || def.level >= 3 || !!isAdminFlag;
  if (superAdmin) {
    return {
      roleKey: key,
      roleName: def.name,
      level: def.level,
      modules: [...ALL_MODULES],
      isSuper: true,
    };
  }
  // 人员例外授权（console_role_grants.extraModules）在运行时合并
  let extras: string[] = [];
  if (userId) {
    try {
      const db = await getDb();
      const [g] = await db
        .select({ extraModules: consoleRoleGrants.extraModules })
        .from(consoleRoleGrants)
        .where(eq(consoleRoleGrants.userId, userId))
        .limit(1);
      if (g && Array.isArray(g.extraModules)) {
        extras = g.extraModules.filter((m) => ALL_MODULES.includes(m));
      }
    } catch (err) {
      console.error('[permissions] 读取例外授权失败（按无例外处理）', err);
    }
  }
  const merged = ALL_MODULES.filter((m) => def.modules.includes(m) || extras.includes(m));
  return {
    roleKey: key,
    roleName: def.name,
    level: def.level,
    modules: merged,
    isSuper: false,
  };
}

/**
 * API 路径 → 所需模块（requireOps 里统一做模块级校验）
 *
 * 返回数组 = 任一命中即可（如条目接口 M1/M2 共用）。
 * 返回 null = 该路径不做模块级限制（模块清单、权限管理等基础接口）。
 */
export function modulesForApiPath(pathname: string): string[] | null {
  const p = pathname.replace(/\/+$/, '');
  if (p === '/api/console/modules') return null;
  if (p === '/api/console/stats') return ['M5'];
  if (p.startsWith('/api/console/permissions')) return ['M8'];
  if (p.startsWith('/api/console/notifications')) return ['M9'];
  if (p.startsWith('/api/console/referral')) return ['M10'];
  if (p.startsWith('/api/console/geo')) return ['M6'];
  if (p.startsWith('/api/console/ai')) return ['M12'];
  if (p.startsWith('/api/console/content/metrics')) return ['M11'];
  if (p.startsWith('/api/console/content/assets') || p.startsWith('/api/console/content/asset-packs'))
    return ['M3'];
  if (p.startsWith('/api/console/content/publish') || p.startsWith('/api/console/content/accounts'))
    return ['M4'];
  if (p.startsWith('/api/console/content/masters')) return ['M2'];
  if (
    p.startsWith('/api/console/content/entries') ||
    p.startsWith('/api/console/content/week') ||
    p.startsWith('/api/console/content/topics') ||
    p.startsWith('/api/console/content/templates') ||
    p.startsWith('/api/console/content/schedule-batch') ||
    p.startsWith('/api/console/content/reuse') ||
    p.startsWith('/api/console/content/calendar')
  ) {
    return ['M1', 'M2'];
  }
  return null;
}

// ── 角色 CRUD ──────────────────────────────────────────────

export function validateRoleKey(raw: unknown): { ok: true; key: string } | { ok: false; message: string } {
  const key = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!/^[a-z][a-z0-9_]{1,19}$/.test(key)) {
    return { ok: false, message: '角色标识需为 2-20 位小写字母/数字/下划线，且以字母开头' };
  }
  return { ok: true, key };
}

export function normalizeModuleList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<string>();
  for (const m of raw) {
    const s = String(m).trim().toUpperCase();
    if (ALL_MODULES.includes(s)) set.add(s);
  }
  // 保持模块注册表顺序
  return ALL_MODULES.filter((m) => set.has(m));
}

export async function listRoles(): Promise<ConsoleRole[]> {
  try {
    const db = await getDb();
    const rows = await db.select().from(consoleRoles).orderBy(desc(consoleRoles.level), consoleRoles.createdAt);
    if (rows.length > 0) return rows;
  } catch (err) {
    console.error('[permissions] listRoles 失败', err);
  }
  return Object.entries(BUILTIN).map(([key, v]) => ({
    id: `builtin-${key}`,
    key,
    name: v.name,
    description: null,
    level: v.level,
    modules: v.modules,
    isSystem: true,
    createdAt: '',
    updatedAt: null,
  })) as ConsoleRole[];
}

export async function getRoleByKey(key: string): Promise<ConsoleRole | null> {
  const db = await getDb();
  const [row] = await db.select().from(consoleRoles).where(eq(consoleRoles.key, key)).limit(1);
  return row ?? null;
}

export async function createRole(
  data: { key?: string; name?: string; description?: string; level?: number; modules?: unknown },
  userId: string
) {
  const vk = validateRoleKey(data.key);
  if (!vk.ok) return { ok: false as const, status: 400, message: vk.message };
  const name = String(data.name ?? '').trim();
  if (!name || name.length > 64) return { ok: false as const, status: 400, message: '角色名称必填且不超过 64 字' };
  if (BUILTIN[vk.key]) return { ok: false as const, status: 409, message: '内置角色标识已被占用，请换一个' };
  const level = Number(data.level);
  if (![1, 2, 3].includes(level)) return { ok: false as const, status: 400, message: '级别须为 1(会员)/2(运营)/3(管理员)' };
  const modules = normalizeModuleList(data.modules);
  const db = await getDb();
  const existing = await getRoleByKey(vk.key);
  if (existing) return { ok: false as const, status: 409, message: '角色标识已存在' };
  const [row] = await db
    .insert(consoleRoles)
    .values({
      key: vk.key,
      name,
      description: data.description?.trim() || null,
      level,
      modules,
      isSystem: false,
    })
    .returning();
  invalidateRoleCache();
  void userId;
  return { ok: true as const, role: row };
}

export async function updateRole(
  id: string,
  data: { name?: string; description?: string; level?: number; modules?: unknown },
  actor: { id: string; name: string }
) {
  const db = await getDb();
  const [before] = await db.select().from(consoleRoles).where(eq(consoleRoles.id, id)).limit(1);
  if (!before) return { ok: false as const, status: 404, message: '角色不存在' };

  const patch: Partial<typeof consoleRoles.$inferInsert> = { updatedAt: new Date().toISOString() };
  if (typeof data.name === 'string' && data.name.trim()) patch.name = data.name.trim().slice(0, 64);
  if (typeof data.description === 'string') patch.description = data.description.trim() || null;
  if (data.level !== undefined) {
    const level = Number(data.level);
    if (![1, 2, 3].includes(level)) return { ok: false as const, status: 400, message: '级别须为 1/2/3' };
    if (before.key === 'admin' && level !== 3) return { ok: false as const, status: 400, message: '管理员角色级别不可下调' };
    patch.level = level;
  }
  if (data.modules !== undefined) {
    const mods = normalizeModuleList(data.modules);
    if (before.key === 'admin' && mods.length !== ALL_MODULES.length) {
      return { ok: false as const, status: 400, message: '管理员角色必须保留全部模块' };
    }
    patch.modules = mods;
  }
  // 名称/级别未变 → 不写库（避免空审计噪音由上层决定）
  const [after] = await db.update(consoleRoles).set(patch).where(eq(consoleRoles.id, id)).returning();
  invalidateRoleCache();
  await logAudit(actor, 'role.update', `角色：${before.name}（${before.key}）`, before, after);
  return { ok: true as const, role: after };
}

export async function deleteRole(id: string, actor: { id: string; name: string }) {
  const db = await getDb();
  const [before] = await db.select().from(consoleRoles).where(eq(consoleRoles.id, id)).limit(1);
  if (!before) return { ok: false as const, status: 404, message: '角色不存在' };
  if (before.isSystem) return { ok: false as const, status: 400, message: '内置角色不可删除' };
  // 仍有用户在用该角色则拒绝
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users)
    .where(eq(users.role, before.key));
  if (Number(count) > 0) {
    return { ok: false as const, status: 409, message: `还有 ${count} 个用户使用该角色，请先改派角色` };
  }
  await db.delete(consoleRoles).where(eq(consoleRoles.id, id));
  invalidateRoleCache();
  await logAudit(actor, 'role.delete', `角色：${before.name}（${before.key}）`, before, null);
  return { ok: true as const };
}

// ── 人员例外授权 ──────────────────────────────────────────

export async function listGrants() {
  const db = await getDb();
  return db.select().from(consoleRoleGrants);
}

export async function setGrant(
  userId: string,
  extraModules: unknown,
  note: string | null,
  actor: { id: string; name: string }
) {
  const db = await getDb();
  const mods = normalizeModuleList(extraModules);
  const [before] = await db
    .select()
    .from(consoleRoleGrants)
    .where(eq(consoleRoleGrants.userId, userId))
    .limit(1);

  if (mods.length === 0) {
    if (before) await db.delete(consoleRoleGrants).where(eq(consoleRoleGrants.userId, userId));
    invalidateAuthCache(userId);
    await logAudit(actor, 'grant.clear', `用户 ${userId} 例外授权`, before ?? null, null);
    return { ok: true as const, grant: null };
  }

  const [row] = await db
    .insert(consoleRoleGrants)
    .values({ userId, extraModules: mods, note: note?.trim() || null, updatedBy: actor.id, updatedAt: new Date().toISOString() })
    .onConflictDoUpdate({
      target: consoleRoleGrants.userId,
      set: { extraModules: mods, note: note?.trim() || null, updatedBy: actor.id, updatedAt: new Date().toISOString() },
    })
    .returning();
  invalidateAuthCache(userId);
  await logAudit(actor, 'grant.set', `用户 ${userId} 例外授权`, before ?? null, row);
  return { ok: true as const, grant: row };
}

/** 用户 × 角色 × 例外授权 一览（权限管理页人员面板） */
export async function listUsersWithAccess(keyword?: string) {
  const db = await getDb();
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      phone: users.phone,
      email: users.email,
      role: users.role,
      isAdmin: users.isAdmin,
      createdAt: users.createdAt,
      extraModules: consoleRoleGrants.extraModules,
      grantNote: consoleRoleGrants.note,
    })
    .from(users)
    .leftJoin(consoleRoleGrants, eq(consoleRoleGrants.userId, users.id))
    .orderBy(desc(users.createdAt))
    .limit(500);

  const kw = keyword?.trim().toLowerCase();
  const filtered = kw
    ? rows.filter((r) =>
        [r.name, r.phone, r.email ?? '', r.role ?? ''].some((v) => String(v).toLowerCase().includes(kw))
      )
    : rows;

  const map = await loadRoleMap();
  return filtered.map((r) => {
    const def = map.get(r.role || 'member') ?? BUILTIN.member;
    const extras = Array.isArray(r.extraModules) ? r.extraModules : [];
    return {
      ...r,
      roleName: def.name,
      roleLevel: def.level,
      roleModules: def.modules,
      extraModules: extras,
      effectiveModules: def.level >= 3 ? ALL_MODULES : Array.from(new Set([...def.modules, ...extras])),
    };
  });
}

export async function setUserRole(userId: string, roleKey: string, actor: { id: string; name: string }) {
  const db = await getDb();
  const [before] = await db
    .select({ id: users.id, name: users.name, role: users.role, isAdmin: users.isAdmin })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!before) return { ok: false as const, status: 404, message: '用户不存在' };
  const map = await loadRoleMap();
  if (!map.has(roleKey)) return { ok: false as const, status: 400, message: '目标角色不存在' };
  const def = map.get(roleKey)!;
  if (before.role === 'admin' && roleKey !== 'admin') {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'admin'));
    if (Number(count) <= 1) return { ok: false as const, status: 409, message: '至少保留一名管理员' };
  }
  await db
    .update(users)
    .set({ role: roleKey, isAdmin: roleKey === 'admin' || def.level >= 3, updatedAt: new Date().toISOString() })
    .where(eq(users.id, userId));
  invalidateAuthCache(userId);
  await logAudit(actor, 'user.role', `用户：${before.name}`, before, { role: roleKey });
  return { ok: true as const };
}

// ── 审计 ───────────────────────────────────────────────────

export async function logAudit(
  actor: { id: string; name: string },
  action: string,
  target: string,
  before: unknown,
  after: unknown
) {
  try {
    const db = await getDb();
    await db.insert(consoleAuditLogs).values({
      actorId: actor.id || null,
      actorName: actor.name || null,
      action,
      target,
      before: (before ?? null) as never,
      after: (after ?? null) as never,
    });
  } catch (err) {
    console.error('[permissions] 写审计失败', err);
  }
}

export async function listAudit(limit = 50) {
  const db = await getDb();
  return db.select().from(consoleAuditLogs).orderBy(desc(consoleAuditLogs.createdAt)).limit(Math.min(limit, 200));
}

// ── 平台模板配置 ───────────────────────────────────────────

export interface PlatformTemplateView {
  platform: string;
  label: string;
  titleMax: number;
  bodyMax: number;
  hashtagMax: number;
  imageSpec: string;
  notes: string;
  /** true = 有自定义覆盖；false = 平台默认 spec */
  customized: boolean;
}

const DEFAULT_IMAGE_SPEC: Record<string, string> = {
  douyin: '9:16 竖版封面 1080×1920，26 秒分镜',
  xiaohongshu: '3:4 竖图 1242×1660，最多 9 图位',
  shipinhao: '9:16 竖版 1080×1920，10 秒',
  wechat_mp: '头图 2.35:1（900×383），正文配图宽 1080',
  weibo: '9 图九宫格，单图 1080×1080',
  moments: '9 图九宫格，单图 1:1',
  meituan: '5 张门店/产品图，单图 1:1',
  dianping: '5 张门店/产品图，单图 1:1',
  poi: '门头图 1:1 + 门店环境 16:9',
};

export function defaultPlatformTemplate(p: (typeof PLATFORMS)[number]): PlatformTemplateView {
  return {
    platform: p.key,
    label: p.label,
    titleMax: 30,
    bodyMax: p.spec.maxChars,
    hashtagMax: p.spec.maxHashtags,
    imageSpec: DEFAULT_IMAGE_SPEC[p.key] ?? '',
    notes: p.form,
    customized: false,
  };
}

export async function getPlatformTemplates(): Promise<PlatformTemplateView[]> {
  let overrides: Record<string, Partial<PlatformTemplateView>> = {};
  try {
    const db = await getDb();
    const rows = await db.select().from(platformTemplates);
    for (const r of rows) {
      overrides[r.platform] = {
        titleMax: r.titleMax ?? undefined,
        bodyMax: r.bodyMax ?? undefined,
        hashtagMax: r.hashtagMax ?? undefined,
        imageSpec: r.imageSpec ?? undefined,
        notes: r.notes ?? undefined,
      };
    }
  } catch (err) {
    console.error('[permissions] platform_templates 读取失败', err);
  }
  return PLATFORMS.map((p) => {
    const base = defaultPlatformTemplate(p);
    const o = overrides[p.key];
    if (!o) return base;
    return {
      ...base,
      titleMax: o.titleMax ?? base.titleMax,
      bodyMax: o.bodyMax ?? base.bodyMax,
      hashtagMax: o.hashtagMax ?? base.hashtagMax,
      imageSpec: o.imageSpec ?? base.imageSpec,
      notes: o.notes ?? base.notes,
      customized: true,
    };
  });
}

export async function savePlatformTemplate(
  platform: string,
  data: { titleMax?: number; bodyMax?: number; hashtagMax?: number; imageSpec?: string; notes?: string },
  actor: { id: string; name: string }
) {
  const p = PLATFORMS.find((x) => x.key === platform);
  if (!p) return { ok: false as const, status: 400, message: '未知平台' };
  const intOrNull = (v: unknown, max: number) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > max) return NaN;
    return Math.floor(n);
  };
  const titleMax = intOrNull(data.titleMax, 200);
  const bodyMax = intOrNull(data.bodyMax, 50000);
  const hashtagMax = intOrNull(data.hashtagMax, 50);
  if ([titleMax, bodyMax, hashtagMax].some((n) => Number.isNaN(n))) {
    return { ok: false as const, status: 400, message: '上限须为非负整数（标题 ≤200 / 正文 ≤50000 / 标签 ≤50）' };
  }
  const db = await getDb();
  const [before] = await db
    .select()
    .from(platformTemplates)
    .where(eq(platformTemplates.platform, platform))
    .limit(1);
  const [row] = await db
    .insert(platformTemplates)
    .values({
      platform,
      titleMax,
      bodyMax,
      hashtagMax,
      imageSpec: data.imageSpec?.trim().slice(0, 200) || null,
      notes: data.notes?.trim() || null,
      updatedBy: actor.id,
      updatedAt: new Date().toISOString(),
    })
    .onConflictDoUpdate({
      target: platformTemplates.platform,
      set: {
        titleMax,
        bodyMax,
        hashtagMax,
        imageSpec: data.imageSpec?.trim().slice(0, 200) || null,
        notes: data.notes?.trim() || null,
        updatedBy: actor.id,
        updatedAt: new Date().toISOString(),
      },
    })
    .returning();
  await logAudit(actor, 'template.update', `平台模板：${p.label}`, before ?? null, row);
  return { ok: true as const, template: row };
}
