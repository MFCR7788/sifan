import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { dispatchNotifications } from '@/lib/console/notifications-repo';

/**
 * M9 通知中心 · 立即检查并推送（手动触发，与 cron 走同一个 dispatch）
 *
 *   POST /api/console/notifications/dispatch
 */
export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const result = await dispatchNotifications();
    return NextResponse.json(result);
  } catch (err) {
    console.error('[notifications/dispatch] 调度失败', err);
    return NextResponse.json({ error: '通知调度失败' }, { status: 500 });
  }
}
