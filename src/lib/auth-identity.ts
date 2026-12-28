/**
 * 登录身份解析（页面守卫与接口守卫共用）
 *
 * 2026-12-29 评审整改（P2-5）：
 *   此前 guard.ts（getConsoleViewer）与 api-auth.ts（resolveUser）各写一份
 *   「查 30s 缓存 → 未命中查库 getUserById → 校验 isActive → resolveAccess → 写缓存」
 *   的 25 行逻辑，两处字段稍有出入就会造成「页面能进、接口报 403」这类漂移。
 *   统一收敛到 resolveCachedUser(userId)。
 *
 * 语义约定：
 *   - 返回 null：未登录形态（用户不存在 / 已停用）——由调用方决定 401 或重定向；
 *   - 抛异常：查库失败由调用方 try/catch 记录日志并一律按「未登录/拒绝」处理
 *     （数据库抖动时绝不能放行）。
 */
import { userManager } from '@/storage/database/userManager';
import { resolveAccess } from '@/lib/console/permissions';
import {
  getAuthCache,
  setAuthCache,
  type CachedAuthUser,
  type CachedAuthAccess,
} from '@/lib/auth-cache';
import type { UserRole } from '@/lib/roles';

export interface ResolvedAuthIdentity {
  user: CachedAuthUser;
  access: CachedAuthAccess;
}

/** 把角色级别折算成三档 UserRole（供 roleSatisfies 使用） */
export function levelToRole(level: number): UserRole {
  if (level >= 3) return 'admin';
  if (level >= 2) return 'ops';
  return 'member';
}

/**
 * 按 userId 取「用户 + 权限」（带 30s 进程内短缓存）。
 *
 * 缓存命中直接返回；未命中查库（getUserById 已显式列清单去 password），
 * isActive === false 视为无效用户（不缓存、直接返回 null），否则解析权限并写入缓存。
 * 角色/授权变更、用户停用由对应写接口调用 invalidateAuthCache() 立即失效。
 */
export async function resolveCachedUser(
  userId: string
): Promise<ResolvedAuthIdentity | null> {
  const cached = getAuthCache(userId);
  if (cached) return cached;

  const user = await userManager.getUserById(userId);
  if (!user || user.isActive === false) return null;

  const access = await resolveAccess(user.role, user.isAdmin, user.id);
  setAuthCache(
    userId,
    {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      isAdmin: user.isAdmin,
      isActive: user.isActive,
    },
    {
      level: access.level,
      isSuper: access.isSuper,
      roleKey: access.roleKey,
      roleName: access.roleName,
      modules: access.modules,
    }
  );

  return {
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      isAdmin: user.isAdmin,
      isActive: user.isActive,
    },
    access: {
      level: access.level,
      isSuper: access.isSuper,
      roleKey: access.roleKey,
      roleName: access.roleName,
      modules: access.modules,
    },
  };
}
