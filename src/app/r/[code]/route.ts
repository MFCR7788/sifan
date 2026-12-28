import { NextRequest, NextResponse } from 'next/server';
import { getLinkByCode, recordVisit, resolveRedirect } from '@/lib/console/referral-repo';
import { visitorFingerprint } from '@/lib/console/referral';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * M10 客户裂变 · 公开短链跳转
 *
 *   GET /r/<code>  → 302 到目标页（自动补 utm_source / utm_medium / utm_campaign）
 *                   同时记一条访问事件（IP 只留 hash，不存明文）
 *
 * 这是唯一一个不需要登录的中台相关端点 —— 它面向客户。
 * 所以：只做跳转与计数，不回显任何中台数据；短链不存在时落到官网首页。
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  let link = null;
  try {
    link = await getLinkByCode(code);
  } catch (err) {
    console.error('[r/:code] 查询短链失败', err);
  }

  if (!link) {
    return NextResponse.redirect(new URL('/', request.url), 302);
  }

  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      null;
    const ua = request.headers.get('user-agent');
    await recordVisit({
      linkId: link.id,
      visitorKey: visitorFingerprint(ip, ua),
      ua,
      referer: request.headers.get('referer'),
    });
  } catch (err) {
    console.error('[r/:code] 记录访问失败（不影响跳转）', err);
  }

  const res = NextResponse.redirect(resolveRedirect(link), 302);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
