import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { sendTestNotification } from '@/lib/console/notifications-repo';

/**
 * M9 通知中心 · 发测试通知（验证飞书 webhook 是否打通）
 *
 *   POST /api/console/notifications/test
 */
export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const res = await sendTestNotification();
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: res.error ?? '发送失败' }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[notifications/test] 发送失败', err);
    return NextResponse.json({ error: '发送测试通知失败' }, { status: 500 });
  }
}
