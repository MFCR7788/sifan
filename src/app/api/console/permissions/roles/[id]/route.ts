import { NextRequest, NextResponse } from 'next/server';
import { requireConsoleAdmin } from '@/lib/api-auth';
import { updateRole, deleteRole } from '@/lib/console/permissions';

/**
 * M8 权限管理 · 单个角色 改 / 删
 *
 *   PATCH  /api/console/permissions/roles/:id
 *          { name?, description?, level?, modules? } → { role }
 *   DELETE /api/console/permissions/roles/:id
 *          内置角色 400；仍有用户占用 409
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireConsoleAdmin(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const res = await updateRole(id, body || {}, { id: guard.user.id, name: guard.user.name });
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json({ role: res.role });
  } catch (err) {
    console.error('[permissions/roles/:id] 更新失败', err);
    return NextResponse.json({ error: '更新角色失败' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireConsoleAdmin(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  try {
    const res = await deleteRole(id, { id: guard.user.id, name: guard.user.name });
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[permissions/roles/:id] 删除失败', err);
    return NextResponse.json({ error: '删除角色失败' }, { status: 500 });
  }
}
