import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { validateMaster } from '@/lib/console/content-validate';
import {
  getMaster,
  updateMaster,
  deleteMaster,
  listEntries,
} from '@/lib/console/content-repo';

/**
 * M2 内容工坊 · 母版详情 / 修改 / 删除
 *
 *   GET    /api/console/content/masters/:id          → { master, entries }
 *   PATCH  /api/console/content/masters/:id          → { master }（局部更新）
 *   DELETE /api/console/content/masters/:id          → { deletedEntries }（条目级联）
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  try {
    const master = await getMaster(id);
    if (!master) return NextResponse.json({ error: '母版不存在' }, { status: 404 });
    const entries = await listEntries({ masterId: id, limit: 100 });
    return NextResponse.json({ master, entries });
  } catch (err) {
    console.error('[content/masters/:id] 查询失败', err);
    return NextResponse.json({ error: '查询母版失败' }, { status: 500 });
  }
}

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

  const parsed = validateMaster(raw, { partial: true });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    const exists = await getMaster(id);
    if (!exists) return NextResponse.json({ error: '母版不存在' }, { status: 404 });
    const master = await updateMaster(id, parsed.data);
    return NextResponse.json({ master });
  } catch (err) {
    console.error('[content/masters/:id] 更新失败', err);
    return NextResponse.json({ error: '更新母版失败' }, { status: 500 });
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
    const exists = await getMaster(id);
    if (!exists) return NextResponse.json({ error: '母版不存在' }, { status: 404 });
    const deletedEntries = await deleteMaster(id);
    return NextResponse.json({ ok: true, deletedEntries });
  } catch (err) {
    console.error('[content/masters/:id] 删除失败', err);
    return NextResponse.json({ error: '删除母版失败' }, { status: 500 });
  }
}
