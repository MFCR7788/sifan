import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { userManager } from '@/storage/database/userManager';
import { roleSatisfies, type UserRole } from '@/lib/roles';
import type { RequiredRole } from '@/lib/roles';
import { resolveAccess, ALL_MODULES, moduleAllowed } from './permissions';
import { CONSOLE_MODULES } from './modules';
import { verifyToken } from '@/lib/auth';
import { SESSION_COOKIE } from '@/lib/session';
import { getAuthCache, setAuthCache } from '@/lib/auth-cache';
import { logger } from '@/utils/logger';

/**
 * 中台服务端守卫（页面级）
 *
 * 为什么 layout 里已经判了角色，这里还要再判一次：
 *   layout 是客户端组件，只在浏览器里生效 —— 直接 curl /console/permissions
 *   仍能拿到 HTML。权限的最终边界必须在服务端。
 *
 * 与 API 层的 requireOps / requireConsoleAdmin 构成两道防线：
 *   页面级 —— 决定「看不看得到页面」
 *   接口级 —— 决定「能不能读写数据」
 *
 * 2026-12-28（M8 权限管理）：
 *   角色不再只有三档 —— users.role 可以是 console_roles 里的任意自定义角色。
 *   viewer 新增 roleKey / roleName / modules；页面守卫在角色门槛之外再做模块级判定，
 *   菜单、页面、接口三处读的都是同一份「模块清单」。
 */

export interface ConsoleViewer {
  id: string;
  name: string;
  role: UserRole;
  isAdmin: boolean;
  /** 角色键（内置 admin/ops/member 或自定义角色 key） */
  roleKey: string;
  /** 角色显示名 */
  roleName: string;
  /** 可访问模块 id 列表（M1、M2…） */
  modules: string[];
}

/** 把角色级别折算成三档 UserRole（供 roleSatisfies 使用） */
function levelToRole(level: number): UserRole {
  if (level >= 3) return 'admin';
  if (level >= 2) return 'ops';
  return 'member';
}

/**
 * 取当前登录用户（服务端）
 *
 * 生产环境的会话是 httpOnly cookie（domain=.zjsifan.com，7 天），
 * 中台与官网读同一份，所以登录态天然共享，不需要额外 SSO 协议。
 */
export async function getConsoleViewer(): Promise<ConsoleViewer | null> {
  // ⚠️ 这里不能把 cookies() 放进 try-catch ——
  // Next.js 用抛异常的方式标记「此路由需动态渲染」，
  // 一旦吞掉，Next 会认为可以静态渲染，
  // 结果是**守卫整个失效**（构建期就会报 dynamic server usage）。
  // 所以：cookies() 在 try 之外，只有查库放进 try。
  const cookieStore = await cookies();
  // 2026-12-28 安全整改：只认签名 token cookie（此前读未签名的 userId cookie，
  // 任何人改一个 cookie 就能以管理员身份进入中台）。
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = verifyToken(token);
  const userId = payload?.userId;
  if (!userId) return null;

  // 与接口层共用同一份 30s 鉴权缓存（权限变更 / 停用由写接口立即失效）
  const cached = getAuthCache(userId);
  if (cached) {
    const { user, access } = cached;
    return {
      id: user.id,
      name: user.name,
      role: levelToRole(access.level),
      isAdmin: access.isSuper,
      roleKey: access.roleKey,
      roleName: access.roleName,
      modules: access.modules,
    };
  }

  let user;
  try {
    user = await userManager.getUserById(userId);
  } catch (err) {
    // 🔴 查库失败必须视为「未登录」，绝不能放行 ——
    // 否则数据库一抖动，中台就直接敞开给未授权访问。
    logger.error('[console] 会话校验失败，拒绝访问', err);
    return null;
  }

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
    id: user.id,
    name: user.name,
    role: levelToRole(access.level),
    isAdmin: access.isSuper,
    roleKey: access.roleKey,
    roleName: access.roleName,
    modules: access.modules,
  };
}

/** 当前 viewer 能否进入某模块（按相对 href，如 '/schedule'） */
export function viewerCanModule(viewer: ConsoleViewer, href: string): boolean {
  const mod = CONSOLE_MODULES.find((m) => m.href === href);
  if (!mod) return true;
  return moduleAllowed(viewer.modules, mod.id);
}

/**
 * 中台页面守卫：不满足门槛就重定向
 *
 * @param required 最低角色门槛
 * @param to       不满足时的跳转目标
 * @param moduleHref 模块级校验（相对 href，如 '/permissions'）；缺省不校验
 */
export async function requireConsolePage(
  required: RequiredRole,
  to = '/console',
  moduleHref?: string
): Promise<ConsoleViewer> {
  const viewer = await getConsoleViewer();

  if (!viewer) {
    redirect('/login?next=/console');
  }

  if (!roleSatisfies(viewer.role, required)) {
    // 无权访问时不暴露「页面存在」，直接回中台首页
    redirect(to);
  }

  if (moduleHref && !viewerCanModule(viewer, moduleHref)) {
    redirect(to);
  }

  return viewer;
}

/** 全量模块 id（供菜单等处复用） */
export { ALL_MODULES };
