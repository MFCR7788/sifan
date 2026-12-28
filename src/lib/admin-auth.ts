import { NextRequest, NextResponse } from 'next/server';
import { userManager } from '@/storage/database/userManager';
import { normalizeRole } from './roles';
import { readSessionToken, resolveSessionUserId } from './session';
import { logger } from '@/utils/logger';

/**
 * 管理端鉴权
 *
 * ⚠️ 安全说明（2026-11-19 修复）：
 *   旧实现无论是否携带凭据都返回 `isAdmin: true`，导致所有 /api/admin/*
 *   接口对未登录访客开放（可读取用户手机号、订单、会员、交易等数据）。
 *   现改为：必须携带有效身份 → 查库确认 isAdmin → 否则一律 401/403。
 *
 * ⚠️ 安全说明（2026-12-28 修复）：
 *   身份只认**签名 token**（token cookie 或 Authorization: Bearer）。
 *   已删除 x-user-id 请求头与 userId cookie 分支 —— 此前
 *   `curl -H 'x-user-id: <管理员id>' /api/admin/users` 即可冒充管理员。
 *
 * 2026-12-28：新增 role 字段（admin / ops / member）。
 *   放行条件为 role === 'admin'；老数据 role 缺失时回落到 isAdmin 布尔，
 *   保证升级期间管理员不会突然掉线。
 */

export interface AuthedAdmin {
  id: string;
  name: string;
  isAdmin: true;
  role: 'admin';
}

/**
 * 校验请求是否来自管理员。
 * 返回管理员信息；失败时返回 null（调用方负责返回 401/403）。
 */
export async function verifyAdmin(
  request: NextRequest
): Promise<AuthedAdmin | null> {
  try {
    // 1) 取身份：只认签名 token（Authorization: Bearer 或 token cookie）
    const userId = resolveSessionUserId(request);

    // 2) 无有效签名身份 → 拒绝
    if (!userId) {
      return null;
    }

    // 3) 查库确认身份与管理员标记
    const user = await userManager.getUserById(userId);
    if (!user || user.isActive === false) {
      return null;
    }

    // 角色优先；老数据 role 未回填时回落到 isAdmin 布尔
    const role = normalizeRole(user.role);
    const isAdmin = role === 'admin' || (!user.role && !!user.isAdmin);
    if (!isAdmin) {
      return null;
    }

    return {
      id: user.id,
      name: user.name,
      isAdmin: true,
      role: 'admin',
    };
  } catch (error) {
    // 鉴权失败一律拒绝，绝不因异常而放行
    logger.error('[admin-auth] 鉴权异常:', error);
    return null;
  }
}

/**
 * 路由守卫：未通过时直接返回 401/403 响应。
 * 用法：
 *   const guard = await requireAdmin(request);
 *   if (!guard.ok) return guard.response;
 */
export async function requireAdmin(request: NextRequest): Promise<
  | { ok: true; admin: AuthedAdmin }
  | { ok: false; response: NextResponse }
> {
  const admin = await verifyAdmin(request);
  if (admin) {
    return { ok: true, admin };
  }

  // 区分「未登录」与「已登录但非管理员」：只认签名 token
  const hasIdentity = !!readSessionToken(request);

  return {
    ok: false,
    response: NextResponse.json(
      {
        success: false,
        error: hasIdentity ? '无管理员权限' : '请先登录',
      },
      { status: hasIdentity ? 403 : 401 }
    ),
  };
}
