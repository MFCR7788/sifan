import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { deleteBrandVar } from '@/lib/console/brand-vars';
import { logAudit } from '@/lib/console/permissions';

/**
 * M2-8 品牌变量库 · 删除单个变量
 *
 *   DELETE /api/console/content/brand-vars/:key
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const { key } = await context.params;
  try {
    const res = await deleteBrandVar(key);
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    await logAudit(
      { id: guard.user.id, name: guard.user.name },
      'brand.delete',
      `品牌变量 {{${key}}}`,
      res.removed,
      null
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[brand-vars/:key] 删除失败', err);
    return NextResponse.json({ error: '删除品牌变量失败' }, { status: 500 });
  }
}
