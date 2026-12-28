import { NextRequest, NextResponse } from 'next/server';
import { dispatchNotifications } from '@/lib/console/notifications-repo';

/**
 * 定时触发 · M9 通知调度（供 crontab 调用）
 *
 *   GET /api/cron/console-notify?token=…    （或 Authorization: Bearer …）
 *
 * token 取环境变量 CONSOLE_NOTIFY_CRON_TOKEN，未配置时回退到服务器 crontab
 * 里既有的 lingji-cron-2026-secret-key（与其它 cron 路由同一把钥匙）。
 * 调度本身幂等（dedupeKey），被重复调用不会重复推送。
 */
function expectedToken(): string {
  return process.env.CONSOLE_NOTIFY_CRON_TOKEN || 'lingji-cron-2026-secret-key';
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const bearer = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const token = sp.get('token') ?? bearer;
  if (!token || token !== expectedToken()) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  try {
    const result = await dispatchNotifications();
    return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[cron/console-notify] 调度失败', err);
    return NextResponse.json({ error: '通知调度失败' }, { status: 500 });
  }
}
