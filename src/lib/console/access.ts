/**
 * M8 权限 · 纯函数（客户端 / 服务端共用，不引入数据库依赖）
 *
 * 从 permissions.ts 拆出，避免客户端组件（侧栏菜单、中台首页）为了 moduleAllowed
 * 把数据库 SDK 打进浏览器包。
 */

import { CONSOLE_MODULES } from './modules';

export const ALL_MODULES: string[] = CONSOLE_MODULES.map((m) => m.id);

export interface AccessInfo {
  /** 角色键（内置 admin/ops/member 或自定义） */
  roleKey: string;
  roleName: string;
  /** 1 会员 / 2 运营 / 3 管理员 */
  level: number;
  /** 可用模块 id（M1、M2…） */
  modules: string[];
  /** 是否管理员（全量） */
  isSuper: boolean;
}

export const BUILTIN: Record<string, { name: string; level: number; modules: string[] }> = {
  admin: { name: '管理员', level: 3, modules: ALL_MODULES },
  ops: { name: '运营', level: 2, modules: ALL_MODULES.filter((m) => m !== 'M8') },
  member: { name: '会员', level: 1, modules: [] },
};

/**
 * 该用户的角色是否包含某模块（严格按模块 id 判定）
 *
 * 注意：排期(M1)与工坊(M2)共用部分条目接口（entries / week / templates …），
 * 这类接口在 modulesForApiPath 中声明为 ['M1','M6'…] 多模块任一即可，
 * 但页面与 /content/masters 等 M2 专属接口必须真正开通 M2 —— 不能用「有 M1 就算有 M2」放行。
 */
export function moduleAllowed(modules: string[], moduleId: string): boolean {
  return modules.includes(moduleId);
}
