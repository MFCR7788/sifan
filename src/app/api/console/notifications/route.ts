import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import {
  listNotifications,
  countUnread,
  getFeishuStatus,
} from '@/lib/console/notifications-repo';

/**
 * M9 通知中心 · 列表
 *
 *   GET /api/console/notifications?limit=50
 *        → { items, unread, feishu: { configured, webhookMasked, hasSecret } }
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const limit = Number(request.nextUrl.searchParams.get('limit') ?? 50) || 50;
  try {
    const [items, unread, feishu] = await Promise.all([
      listNotifications(limit),
      countUnread(),
      getFeishuStatus(),
    ]);
    return NextResponse.json(
      { items, unread, feishu },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[notifications] 查询失败', err);
    return NextResponse.json({ error: '查询通知失败' }, { status: 500 });
  }
}
