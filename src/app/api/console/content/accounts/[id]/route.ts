import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { validateAccount } from '@/lib/console/publish';
import { updateAccount, deleteAccount } from '@/lib/console/publish-repo';

/**
 * M4 发布闸门 · 平台账号详情
 *
 *   PATCH  /api/console/content/accounts/:id
 *   DELETE /api/console/content/accounts/:id
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: '请求体必须是 JSON' }, { status: 400 });
  }

  const parsed = validateAccount(raw, { partial: true });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    const account = await updateAccount(id, parsed.data);
    if (!account) return NextResponse.json({ error: '平台账号不存在' }, { status: 404 });
    return NextResponse.json({ account });
  } catch (err) {
    console.error('[content/accounts/:id] 更新失败', err);
    return NextResponse.json({ error: '更新平台账号失败' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  try {
    await deleteAccount(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[content/accounts/:id] 删除失败', err);
    return NextResponse.json({ error: '删除平台账号失败' }, { status: 500 });
  }
}
