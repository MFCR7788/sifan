import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { deleteTemplate } from '@/lib/console/templates-repo';

/**
 * M1-3 · 排期周模板 删除（内置模板不可删，未入库）
 *
 *   DELETE /api/console/content/templates/:id
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  if (!id) return NextResponse.json({ error: '缺少模板 id' }, { status: 400 });

  try {
    const ok = await deleteTemplate(id);
    if (!ok) return NextResponse.json({ error: '模板不存在' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[content/templates] 删除失败', err);
    return NextResponse.json({ error: '删除排期模板失败' }, { status: 500 });
  }
}
