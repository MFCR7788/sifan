import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { listMetrics, getTrafficSummary } from '@/lib/console/metrics-repo';
import { isDateStr, todayShanghai, addDays } from '@/lib/console/content-dates';

/**
 * M11 数据导入 · 已导入指标查询
 *
 *   GET /api/console/content/metrics?from=&to=&platform=&days=7
 *        → { rows, traffic（近 days 天汇总）, from, to }
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const sp = request.nextUrl.searchParams;
  const today = todayShanghai();
  const days = Math.min(Math.max(Number(sp.get('days') ?? 7) || 7, 1), 90);
  const to = sp.get('to') && isDateStr(sp.get('to')) ? (sp.get('to') as string) : today;
  const from = sp.get('from') && isDateStr(sp.get('from')) ? (sp.get('from') as string) : addDays(to, -(days - 1));
  const platform = sp.get('platform') ?? undefined;

  try {
    const [rows, traffic] = await Promise.all([
      listMetrics({ from, to, platform, limit: 500 }),
      getTrafficSummary(days, today),
    ]);
    return NextResponse.json(
      { rows, count: rows.length, from, to, traffic },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[content/metrics] 查询失败', err);
    return NextResponse.json({ error: '查询指标失败' }, { status: 500 });
  }
}
