/**
 * 角色模型（权限最小可用版）
 *
 * 背景：此前服务端只有 users.isAdmin 一个布尔，表达不了
 *      「内容运营 / 视频运营 / 店长 / 导购」这类分工，
 *      只能靠"是不是管理员"一刀切。这里引入三档角色，
 *      与《路耐内容中台 v2.0》A3 的「角色 × 功能 × 平台」方向一致，
 *      但本轮只落最小版，完整可自定义矩阵留到内容中台阶段一次做完。
 *
 *   admin  —— 管理员：全量访问，含管理后台
 *   ops    —— 运营：内容与资源运营 + 工作台工具，不进管理后台
 *   member —— 普通会员：工作台工具 + 个人中心
 *
 * 对应关系：
 *   isAdmin（布尔，兼容保留）  ⟺  role === 'admin'
 *   应用注册表的 requiredRole 三档：
 *     public  → 所有人
 *     member  → member / ops / admin
 *     admin   → 仅 admin
 */

export type UserRole = 'admin' | 'ops' | 'member';

export const USER_ROLES: UserRole[] = ['admin', 'ops', 'member'];

export const ROLE_META: Record<
  UserRole,
  { label: string; desc: string }
> = {
  admin: { label: '管理员', desc: '全量访问，含管理后台与用户管理' },
  ops: { label: '运营', desc: '内容与资源运营，以及工作台营销工具' },
  member: { label: '会员', desc: '工作台营销工具与个人中心' },
};

/** 角色等级：member(1) < ops(2) < admin(3) */
const ROLE_LEVEL: Record<UserRole, number> = {
  member: 1,
  ops: 2,
  admin: 3,
};

/**
 * 应用注册表的访问门槛
 *
 * 与 UserRole（用户角色）同名但含义不同 —— 这里是「访问某模块的最低角色」：
 *   public  —— 所有人（含未登录）
 *   member  —— member / ops / admin
 *   ops     —— ops / admin（内容中台等员工侧模块）
 *   admin   —— 仅 admin
 */
export type RequiredRole = 'admin' | 'ops' | 'member' | 'public';

/** 把库里可能出现的脏值收敛成合法角色 */
export function normalizeRole(raw: unknown): UserRole {
  return raw === 'admin' || raw === 'ops' ? raw : 'member';
}

/** 该角色是否达到门槛 */
export function roleSatisfies(
  role: UserRole | null | undefined,
  required: RequiredRole
): boolean {
  if (required === 'public') return true;
  if (!role) return false;
  if (required === 'admin') return role === 'admin';
  if (required === 'ops') return ROLE_LEVEL[role] >= ROLE_LEVEL.ops;
  return ROLE_LEVEL[role] >= ROLE_LEVEL.member;
}
