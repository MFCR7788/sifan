import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { listPacks, createPack } from '@/lib/console/asset-packs-repo';

/**
 * M3 素材包
 *
 *   GET  /api/console/content/asset-packs      → { packs, count }
 *   POST /api/console/content/asset-packs      { name, description?, assetIds: [] } → 201 { pack }
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const packs = await listPacks(100);
    return NextResponse.json({ packs, count: packs.length }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[asset-packs] 查询失败', err);
    return NextResponse.json({ error: '查询素材包失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const body = await request.json();
    const res = await createPack(body || {}, guard.user.id);
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json({ pack: res.pack }, { status: 201 });
  } catch (err) {
    console.error('[asset-packs] 创建失败', err);
    return NextResponse.json({ error: '创建素材包失败' }, { status: 500 });
  }
}
