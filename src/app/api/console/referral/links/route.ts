import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import {
  listLinksWithStats,
  summarize,
  createLink,
  visitTrend,
} from '@/lib/console/referral-repo';
import { REFERRAL_CHANNELS, shortLinkUrl } from '@/lib/console/referral';

/**
 * M10 客户裂变 · 短链列表 / 生成
 *
 *   GET  /api/console/referral/links?limit=100
 *        → { links: [{ ..., shortUrl }], summary, channels, trend }
 *   POST /api/console/referral/links
 *        { entryId? , title?, targetUrl?, channel?, platform? } → 201 { link, shortUrl }
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const limit = Number(request.nextUrl.searchParams.get('limit') ?? 100) || 100;
    const rows = await listLinksWithStats(limit);
    const links = rows.map((r) => ({ ...r, shortUrl: shortLinkUrl(r.code) }));
    const [summary, trend] = await Promise.all([Promise.resolve(summarize(rows)), visitTrend(14)]);
    return NextResponse.json(
      { links, summary, channels: REFERRAL_CHANNELS, trend },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[referral/links] 查询失败', err);
    return NextResponse.json({ error: '查询短链失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const res = await createLink(
      {
        entryId: body?.entryId,
        title: body?.title,
        targetUrl: body?.targetUrl,
        channel: body?.channel,
        platform: body?.platform,
      },
      guard.user.id
    );
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json(
      { link: { ...res.link, shortUrl: res.shortUrl }, shortUrl: res.shortUrl },
      { status: 201 }
    );
  } catch (err) {
    console.error('[referral/links] 生成失败', err);
    return NextResponse.json({ error: '生成短链失败' }, { status: 500 });
  }
}
