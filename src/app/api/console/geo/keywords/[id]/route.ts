import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { deleteKeyword, updateKeyword } from '@/lib/console/geo-repo';

/**
 * M6 GEO 监测 · 单个问法
 *
 *   PATCH  /api/console/geo/keywords/:id { keyword?, category?, weight?, isActive? } → { keyword }
 *   DELETE /api/console/geo/keywords/:id → { ok: true }
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await context.params;
  try {
    const body = await request.json();
    const res = await updateKeyword(id, {
      keyword: body?.keyword,
      category: body?.category,
      weight: body?.weight,
      isActive: body?.isActive,
    });
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json({ keyword: res.keyword });
  } catch (err) {
    console.error('[geo/keywords/:id] 更新失败', err);
    return NextResponse.json({ error: '更新问法失败' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await context.params;
  try {
    const res = await deleteKeyword(id);
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[geo/keywords/:id] 删除失败', err);
    return NextResponse.json({ error: '删除问法失败' }, { status: 500 });
  }
}
