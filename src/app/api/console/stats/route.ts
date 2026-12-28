import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { getDashboardSummary } from '@/lib/console/stats-repo';

/**
 * M5 数据看板 · 聚合概览
 *
 *   GET /api/console/stats
 *
 * 今日状态 / 本周完成率 / 分平台统计 / 每日柱状 / GEO 均值 / 最近发布 / 今日失败。
 * 全部从 content_* 表现算，不维护冗余统计表。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const summary = await getDashboardSummary();
    return NextResponse.json(summary, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[console/stats] 聚合失败', err);
    return NextResponse.json({ error: '统计聚合失败' }, { status: 500 });
  }
}
