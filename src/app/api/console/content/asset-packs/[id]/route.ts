import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { deletePack } from '@/lib/console/asset-packs-repo';

/**
 * M3 素材包 · 删除
 *
 *   DELETE /api/console/content/asset-packs/:id
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await context.params;
  try {
    const res = await deletePack(id);
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[asset-packs/:id] 删除失败', err);
    return NextResponse.json({ error: '删除素材包失败' }, { status: 500 });
  }
}
