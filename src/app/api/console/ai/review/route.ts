import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import {
  countPendingReviews,
  listDailyReports,
  listReviews,
} from '@/lib/console/ai-worker';

/**
 * AI 员工 · 待审队列与日报
 *
 *   GET  /api/console/ai/review              → { pending, items, reports }
 *   GET  /api/console/ai/review?status=pending → 只看某个状态
 *
 * 审核动作在 /api/console/ai/review/[id]（通过 / 驳回 / 落库）。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const status = request.nextUrl.searchParams.get('status') ?? undefined;
    const [pending, items, reports] = await Promise.all([
      countPendingReviews(),
      listReviews({ status: status ?? undefined, limit: 50 }),
      listDailyReports(14),
    ]);
    return NextResponse.json({ pending, items, reports });
  } catch (err) {
    console.error('[ai/review] 读取失败', err);
    return NextResponse.json({ error: '读取待审队列失败' }, { status: 500 });
  }
}
