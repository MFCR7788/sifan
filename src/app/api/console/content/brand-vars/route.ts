import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { listBrandVars, saveBrandVar } from '@/lib/console/brand-vars';
import { logAudit } from '@/lib/console/permissions';

/**
 * M2-8 品牌变量库
 *
 *   GET  /api/console/content/brand-vars        → { items, count }
 *   POST /api/console/content/brand-vars        { key, label, value, category?, sort? } （新增或覆盖）
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const items = await listBrandVars();
    return NextResponse.json({ items, count: items.length }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[brand-vars] 查询失败', err);
    return NextResponse.json({ error: '查询品牌变量失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const body = await request.json();
    const res = await saveBrandVar(
      {
        key: body?.key,
        label: body?.label,
        value: body?.value,
        category: body?.category,
        sort: body?.sort,
      },
      guard.user.id
    );
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    await logAudit(
      { id: guard.user.id, name: guard.user.name },
      'brand.update',
      `品牌变量 {{${res.item.key}}}`,
      null,
      res.item
    );
    return NextResponse.json({ item: res.item }, { status: 201 });
  } catch (err) {
    console.error('[brand-vars] 保存失败', err);
    return NextResponse.json({ error: '保存品牌变量失败' }, { status: 500 });
  }
}
