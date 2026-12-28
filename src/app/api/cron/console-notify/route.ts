import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { dispatchNotifications } from '@/lib/console/notifications-repo';

/**
 * 定时触发 · M9 通知调度（供 crontab 调用）
 *
 *   GET /api/cron/console-notify
 *   Header: Authorization: Bearer <CONSOLE_NOTIFY_CRON_TOKEN>
 *
 * 2026-12-28 安全整改：
 *   1) 删除硬编码回退密钥（lingji-cron-2026-secret-key）——此前任何人知道
 *      这个写死在源码里的字符串就能触发通知调度；
 *   2) 未配置 CONSOLE_NOTIFY_CRON_TOKEN 时一律 403（fail closed）；
 *   3) 只接受 Authorization: Bearer 头，不再接受 ?token= 查询参数
 *      （查询参数会进 nginx / 代理访问日志，等于明文泄漏）。
 * 调度本身幂等（dedupeKey），被重复调用不会重复推送。
 */
function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET(request: NextRequest) {
  const expected = process.env.CONSOLE_NOTIFY_CRON_TOKEN?.trim() || '';
  if (!expected) {
    // 未配置密钥时直接拒绝，绝不回退到任何默认值
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const authHeader = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  const token = match?.[1]?.trim() || '';
  if (!token || !timingSafeEquals(token, expected)) {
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
