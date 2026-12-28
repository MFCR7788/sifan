import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { userManager } from '@/storage/database/userManager';
import { normalizeRole, roleSatisfies, type UserRole } from '@/lib/roles';
import type { RequiredRole } from '@/lib/roles';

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
 */

export interface ConsoleViewer {
  id: string;
  name: string;
  role: UserRole;
  isAdmin: boolean;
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
  const userId = cookieStore.get('userId')?.value;
  if (!userId) return null;

  let user;
  try {
    user = await userManager.getUserById(userId);
  } catch (err) {
    // 🔴 查库失败必须视为「未登录」，绝不能放行 ——
    // 否则数据库一抖动，中台就直接敞开给未授权访问。
    console.error('[console] 会话校验失败，拒绝访问', err);
    return null;
  }

  if (!user || user.isActive === false) return null;

  const role = normalizeRole(user.role);
  const isAdmin = role === 'admin' || (!user.role && !!user.isAdmin);

  return {
    id: user.id,
    name: user.name,
    role: isAdmin ? 'admin' : role,
    isAdmin,
  };
}

/**
 * 中台页面守卫：不满足门槛就重定向
 *
 * @param required 最低角色门槛
 * @param to       不满足时的跳转目标
 */
export async function requireConsolePage(
  required: RequiredRole,
  to = '/console'
): Promise<ConsoleViewer> {
  const viewer = await getConsoleViewer();

  if (!viewer) {
    redirect('/login?next=/console');
  }

  if (!roleSatisfies(viewer.role, required)) {
    // 无权访问时不暴露「页面存在」，直接回中台首页
    redirect(to);
  }

  return viewer;
}
