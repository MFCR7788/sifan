/**
 * 鉴权短缓存（进程内 · 30 秒 TTL）
 *
 * resolveUser / getConsoleViewer 每次请求都要查两次库：
 *   1) users 表取用户（isActive / role / isAdmin）
 *   2) resolveAccess：角色表（已自带 30s 缓存）+ 例外授权表
 * 对「页面上点一次就并发 6–12 个接口」的中台来说，这两次查询会被重复很多遍。
 *
 * 这里缓存「用户 + 权限」解析结果 30 秒：
 *   - 用户被停用（isActive === false）：写接口主动失效，且缓存命中时再核对 isActive；
 *   - 角色 / 例外授权变更：permissions.ts 的写接口会调用 invalidateAuthCache()（或按 userId）；
 *   - 管理员改用户（角色 / 停用）：admin/users PATCH 调用 invalidateAuthCache(id)。
 * 进程内 Map 只在单实例有效；多实例部署时最长 30 秒收敛，与 ROLE_TTL 同一量级。
 */

export interface CachedAuthUser {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  role: string;
  isAdmin: boolean;
  isActive: boolean;
}

export interface CachedAuthAccess {
  level: number;
  isSuper: boolean;
  roleKey: string;
  roleName: string;
  modules: string[];
}

interface Entry {
  at: number;
  user: CachedAuthUser;
  access: CachedAuthAccess;
}

const TTL_MS = 30_000;
const MAX_ENTRIES = 2000;

const store = new Map<string, Entry>();

export function getAuthCache(
  userId: string
): { user: CachedAuthUser; access: CachedAuthAccess } | null {
  const e = store.get(userId);
  if (!e) return null;
  if (Date.now() - e.at > TTL_MS) {
    store.delete(userId);
    return null;
  }
  // 用户被停用的结果一律不缓存命中（安全兜底）
  if (e.user.isActive === false) {
    store.delete(userId);
    return null;
  }
  return { user: e.user, access: e.access };
}

export function setAuthCache(
  userId: string,
  user: CachedAuthUser,
  access: CachedAuthAccess
): void {
  if (user.isActive === false) {
    store.delete(userId);
    return;
  }
  if (store.size >= MAX_ENTRIES) {
    // 简单的容量保护：清掉最早插入的一批
    let i = 0;
    for (const k of store.keys()) {
      store.delete(k);
      if (++i >= Math.floor(MAX_ENTRIES / 4)) break;
    }
  }
  store.set(userId, { at: Date.now(), user, access });
}

/** 传 userId 只失效该用户；不传 = 全清（角色表等全局变更时用） */
export function invalidateAuthCache(userId?: string): void {
  if (userId) store.delete(userId);
  else store.clear();
}
