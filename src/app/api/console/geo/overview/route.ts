import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { getGeoOverview } from '@/lib/console/geo-repo';

/**
 * M6 GEO 监测 · 总览
 *
 *   GET /api/console/geo/overview
 *        → { provider, platforms, categories, keywords, runs, latestRun, prevRun,
 *            matrix, trend, unmatched, confusion, recentProbes }
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const data = await getGeoOverview();
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[geo/overview] 查询失败', err);
    return NextResponse.json({ error: '查询 GEO 监测数据失败' }, { status: 500 });
  }
}
