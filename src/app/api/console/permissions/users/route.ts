import { NextRequest, NextResponse } from 'next/server';
import { requireConsoleAdmin } from '@/lib/api-auth';
import { listUsersWithAccess, setGrant, setUserRole } from '@/lib/console/permissions';

/**
 * M8 权限管理 · 人员与授权
 *
 *   GET   /api/console/permissions/users?q=关键词
 *         → { users: [{ id, name, phone, role, roleName, roleModules, extraModules, effectiveModules, grantNote }] }
 *   PATCH /api/console/permissions/users
 *         { userId, roleKey? }              改派角色
 *         { userId, extraModules: [...], note? } 人员例外授权（追加模块，传 [] 清除）
 */
export async function GET(request: NextRequest) {
  const guard = await requireConsoleAdmin(request);
  if (!guard.ok) return guard.response;

  try {
    const q = request.nextUrl.searchParams.get('q') ?? undefined;
    const users = await listUsersWithAccess(q);
    return NextResponse.json({ users, count: users.length }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[permissions/users] 查询失败', err);
    return NextResponse.json({ error: '查询人员失败' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const guard = await requireConsoleAdmin(request);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const userId = typeof body?.userId === 'string' ? body.userId : '';
    if (!userId) return NextResponse.json({ error: '缺少 userId' }, { status: 400 });
    const actor = { id: guard.user.id, name: guard.user.name };

    if (typeof body.roleKey === 'string' && body.roleKey) {
      const res = await setUserRole(userId, body.roleKey, actor);
      if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    }
    let grantResult: unknown = undefined;
    if (body.extraModules !== undefined) {
      const res = await setGrant(
        userId,
        body.extraModules,
        typeof body.note === 'string' ? body.note : null,
        actor
      );
      grantResult = res.ok ? res.grant : null;
    }
    if (typeof body.roleKey !== 'string' && body.extraModules === undefined) {
      return NextResponse.json({ error: '没有可更新的字段' }, { status: 400 });
    }
    return NextResponse.json(
      grantResult !== undefined ? { ok: true, grant: grantResult } : { ok: true }
    );
  } catch (err) {
    console.error('[permissions/users] 更新失败', err);
    return NextResponse.json({ error: '更新人员权限失败' }, { status: 500 });
  }
}
