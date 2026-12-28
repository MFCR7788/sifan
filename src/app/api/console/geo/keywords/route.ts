import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { createKeyword, listKeywords } from '@/lib/console/geo-repo';
import { GEO_CATEGORIES } from '@/lib/console/geo';

/**
 * M6 GEO 监测 · 问法关键词库
 *
 *   GET  /api/console/geo/keywords → { keywords, categories }
 *   POST /api/console/geo/keywords { keyword, category?, weight?, isActive? } → 201 { keyword }
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const keywords = await listKeywords();
    return NextResponse.json(
      { keywords, categories: GEO_CATEGORIES },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[geo/keywords] 查询失败', err);
    return NextResponse.json({ error: '查询问法失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const body = await request.json();
    const res = await createKeyword(
      { keyword: body?.keyword, category: body?.category, weight: body?.weight, isActive: body?.isActive },
      guard.user.id
    );
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json({ keyword: res.keyword }, { status: 201 });
  } catch (err) {
    console.error('[geo/keywords] 新增失败', err);
    return NextResponse.json({ error: '新增问法失败' }, { status: 500 });
  }
}
