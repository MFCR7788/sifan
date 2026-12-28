import { NextRequest, NextResponse } from 'next/server';
import { userManager } from '@/storage/database/userManager';
import { roleSatisfies, type UserRole } from './roles';
import { resolveAccess, modulesForApiPath, moduleAllowed } from './console/permissions';
import { resolveSessionUserId } from './session';
import { getAuthCache, setAuthCache } from './auth-cache';
import { logger } from '@/utils/logger';

/**
 * 通用接口鉴权
 *
 * 与 admin-auth.ts 的 requireAdmin 配套，覆盖「登录用户即可访问」与
 * 「仅本人可访问」两类场景。
 *
 * ⚠️ 安全说明（2026-11-19）：
 *   此前多个接口未做任何鉴权校验，导致订单、客户留言、图片归属等信息
 *   可被任意访客读取；/api/init-admin 甚至允许任意人自助创建管理员。
 *   现统一由本模块把关。
 *
 * ⚠️ 安全说明（2026-12-28）：
 *   身份只认**签名 token**（token cookie 或 Authorization: Bearer）。
 *   已删除未签名的 x-user-id 请求头与 userId cookie 分支 —— 任何人都能拿
 *   别人的 userId 拼一个 header / cookie 冒充管理员，这是会话伪造漏洞。
 *
 * 2026-12-28：随角色模型引入 role 字段（admin / ops / member），
 *   isAdmin 布尔保留兼容。
 */

export interface AuthedUser {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  isAdmin: boolean;
  /** 角色（admin / ops / member，由角色级别折算） */
  role: UserRole;
  /** 角色键（内置或自定义） */
  roleKey: string;
  /** 可访问模块 id 列表（M1、M2…） */
  modules: string[];
}

function toRole(level: number): UserRole {
  return level >= 3 ? 'admin' : level >= 2 ? 'ops' : 'member';
}

/**
 * 从请求中解析当前登录用户。
 *
 * 身份只来自签名 token（cookie 或 Authorization: Bearer）；
 * 未签名的 x-user-id / userId cookie 一律忽略。
 */
export async function resolveUser(
  request: NextRequest
): Promise<AuthedUser | null> {
  try {
    const userId = resolveSessionUserId(request);
    if (!userId) return null;

    // 30s 短缓存：命中则跳过 getUserById + resolveAccess 两次查询
    // （角色/授权变更、用户停用由写接口调用 invalidateAuthCache 立即失效）
    const cached = getAuthCache(userId);
    if (cached) {
      const { user, access } = cached;
      return {
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        isAdmin: access.isSuper,
        role: toRole(access.level),
        roleKey: access.roleKey,
        modules: access.modules,
      };
    }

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
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      isAdmin: access.isSuper,
      role: toRole(access.level),
      roleKey: access.roleKey,
      modules: access.modules,
    };
  } catch (error) {
    logger.error('[api-auth] 解析用户异常:', error);
    return null;
  }
}

/** 守卫：必须已登录 */
export async function requireUser(request: NextRequest): Promise<
  | { ok: true; user: AuthedUser }
  | { ok: false; response: NextResponse }
> {
  const user = await resolveUser(request);
  if (user) return { ok: true, user };
  return {
    ok: false,
    response: NextResponse.json({ error: '请先登录' }, { status: 401 }),
  };
}

/**
 * 守卫：仅限本人访问（管理员可访问任意用户数据）
 * 用于「用户私有数据」类接口，如个人图片列表、个人订单。
 */
export async function requireSelfOrAdmin(
  request: NextRequest,
  targetUserId?: string | null
): Promise<
  | { ok: true; user: AuthedUser }
  | { ok: false; response: NextResponse }
> {
  const guard = await requireUser(request);
  if (!guard.ok) return guard;

  const { user } = guard;

  if (user.isAdmin) return { ok: true, user };

  // 未指定目标用户时，视为操作本人数据
  if (!targetUserId || targetUserId === user.id) {
    return { ok: true, user };
  }

  return {
    ok: false,
    response: NextResponse.json({ error: '无权访问他人数据' }, { status: 403 }),
  };
}

/**
 * 守卫：中台接口（/api/console/*）
 *
 * 内容中台是员工视图 —— 会员（member）不应看到排期、工坊与看板。
 * 这里做 API 层的强制校验：**前端隐藏菜单不等于权限控制**。
 *
 * 角色门槛：
 *   ops    —— 大部分中台模块（排期/工坊/素材/发布/看板/GEO/导入/通知）
 *   admin  —— 权限管理（角色与平台账号）
 */
export async function requireOps(
  request: NextRequest
): Promise<
  | { ok: true; user: AuthedUser }
  | { ok: false; response: NextResponse }
> {
  const guard = await requireUser(request);
  if (!guard.ok) return guard;

  const { user } = guard;
  if (!roleSatisfies(user.role, 'ops')) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: '需要运营及以上角色' },
        { status: 403 }
      ),
    };
  }

  // 模块级校验（M8 权限管理）：同一套「角色 → 模块清单」在接口层再判一次。
  // 前端隐藏菜单只是体验层，接口才是边界。
  const need = modulesForApiPath(request.nextUrl.pathname);
  if (need && !need.some((m) => moduleAllowed(user.modules, m))) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `当前角色（${user.roleKey}）未开通该模块权限，请联系管理员在「权限管理」中授权` },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user };
}

/** 守卫：中台管理员接口（角色与平台账号管理） */
export async function requireConsoleAdmin(
  request: NextRequest
): Promise<
  | { ok: true; user: AuthedUser }
  | { ok: false; response: NextResponse }
> {
  const guard = await requireUser(request);
  if (!guard.ok) return guard;

  const { user } = guard;
  if (user.role === 'admin' || user.isAdmin) {
    return { ok: true, user };
  }

  return {
    ok: false,
    response: NextResponse.json(
      { error: '仅管理员可访问' },
      { status: 403 }
    ),
  };
}
