import type { AppModule } from './types';
import { roleSatisfies, normalizeRole, type UserRole } from '@/lib/roles';

/**
 * 应用模块的前端可见性过滤
 *
 * 与服务端鉴权（requireAdmin）配合：
 *   前端 —— 决定卡片是否展示、入口是否可点（体验层）
 *   服务端 —— 决定接口能否读写数据（安全层）
 * 前端过滤只是体验优化，**不能替代服务端鉴权**。
 *
 * 2026-12-28：由「isAdmin 布尔」升级为「role 三档」，
 * 与 users.role 保持同一套判定（见 src/lib/roles.ts）。
 */

export interface ViewerContext {
  /** 是否已登录 */
  isAuthenticated: boolean;
  /** 是否为管理员（兼容旧调用） */
  isAdmin: boolean;
  /** 角色：admin / ops / member（未登录为 null） */
  role?: UserRole | null;
}

/** 解析访问者角色：显式 role 优先，其次由 isAdmin 推导 */
function viewerRole(viewer: ViewerContext): UserRole | null {
  if (!viewer.isAuthenticated) return null;
  if (viewer.role) return normalizeRole(viewer.role);
  return viewer.isAdmin ? 'admin' : 'member';
}

/** 当前访问者能否访问该模块 */
export function canAccess(module: AppModule, viewer: ViewerContext): boolean {
  return roleSatisfies(viewerRole(viewer), module.requiredRole);
}

/** 过滤出可访问的模块 */
export function visibleModules(
  modules: AppModule[],
  viewer: ViewerContext
): AppModule[] {
  return modules.filter((m) => canAccess(m, viewer));
}

/** 按可见性分三档：可用 / 需登录 / 需管理员 */
export function classifyModules(
  modules: AppModule[],
  viewer: ViewerContext
): { accessible: AppModule[]; needLogin: AppModule[]; needAdmin: AppModule[] } {
  const accessible: AppModule[] = [];
  const needLogin: AppModule[] = [];
  const needAdmin: AppModule[] = [];

  for (const m of modules) {
    if (canAccess(m, viewer)) {
      accessible.push(m);
    } else if (m.requiredRole === 'admin') {
      needAdmin.push(m);
    } else {
      needLogin.push(m);
    }
  }

  return { accessible, needLogin, needAdmin };
}

/** 按层级拆分模块（L1 品牌层 / L2 工作台层） */
export function splitByLayer(modules: AppModule[]): {
  brand: AppModule[];
  workbench: AppModule[];
} {
  return {
    brand: modules.filter((m) => m.layer === 'brand'),
    workbench: modules.filter((m) => m.layer === 'workbench'),
  };
}
