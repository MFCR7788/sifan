import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { listBatches } from '@/lib/console/metrics-repo';

/**
 * M11 数据导入 · 导入批次记录
 *
 *   GET /api/console/content/metrics/batches?limit=20
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const limit = Number(request.nextUrl.searchParams.get('limit') ?? 20) || 20;
  try {
    const batches = await listBatches(limit);
    return NextResponse.json({ batches, count: batches.length });
  } catch (err) {
    console.error('[content/metrics/batches] 查询失败', err);
    return NextResponse.json({ error: '查询导入批次失败' }, { status: 500 });
  }
}
