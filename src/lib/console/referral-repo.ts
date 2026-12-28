/**
 * M10 客户裂变 · 数据层
 *
 *   referral_links   短链（code 唯一）
 *   referral_events  访问事件（每次访问一行，visitor_key 用于独立访客去重）
 *
 * 统计在查询时现算（短链量小，不建汇总表）：
 *   visits = 事件数；uniqueVisitors = distinct visitor_key；visits7d = 近 7 天事件数。
 */

import { getDb } from 'coze-coding-dev-sdk';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import {
  referralLinks,
  referralEvents,
  contentEntries,
  type ReferralLink,
} from '@/storage/database/shared/schema';
import {
  channelMeta,
  normalizeCode,
  randomCode,
  REFERRAL_CHANNELS,
  siteBaseUrl,
  shortLinkUrl,
  validateTargetUrl,
  withUtm,
  type ReferralStatRow,
  type ReferralSummary,
} from './referral';

function daysAgoIso(days: number, from = new Date()): string {
  return new Date(from.getTime() - days * 86400_000).toISOString();
}

/** 短链 + 访问统计（一次查询，不 N+1） */
export async function listLinksWithStats(limit = 100): Promise<ReferralStatRow[]> {
  const db = await getDb();
  const links = await db
    .select()
    .from(referralLinks)
    .orderBy(desc(referralLinks.createdAt))
    .limit(Math.min(limit, 200));
  if (links.length === 0) return [];

  const ids = links.map((l) => l.id);
  const sevenAgo = daysAgoIso(7);

  const rows = await db
    .select({
      linkId: referralEvents.linkId,
      visits: sql<number>`count(*)::int`,
      uniqueVisitors: sql<number>`count(distinct ${referralEvents.visitorKey})::int`,
      visits7d: sql<number>`count(*) filter (where ${referralEvents.createdAt} >= ${sevenAgo})::int`,
      lastVisitAt: sql<string | null>`max(${referralEvents.createdAt})`,
    })
    .from(referralEvents)
    .where(inArray(referralEvents.linkId, ids))
    .groupBy(referralEvents.linkId);

  const statMap = new Map(rows.map((r) => [r.linkId, r]));

  return links.map((l) => {
    const s = statMap.get(l.id);
    return {
      id: l.id,
      code: l.code,
      title: l.title,
      channel: l.channel,
      platform: l.platform,
      targetUrl: l.targetUrl,
      entryId: l.entryId,
      createdAt: l.createdAt,
      visits: Number(s?.visits ?? 0),
      uniqueVisitors: Number(s?.uniqueVisitors ?? 0),
      visits7d: Number(s?.visits7d ?? 0),
      lastVisitAt: s?.lastVisitAt ?? null,
    };
  });
}

export function summarize(rows: ReferralStatRow[]): ReferralSummary {
  const byChannelMap = new Map<string, { visits: number; links: number }>();
  for (const c of REFERRAL_CHANNELS) byChannelMap.set(c.key, { visits: 0, links: 0 });
  let totalVisits = 0;
  let totalUnique = 0;
  let visits7d = 0;
  for (const r of rows) {
    totalVisits += r.visits;
    totalUnique += r.uniqueVisitors;
    visits7d += r.visits7d;
    const cur = byChannelMap.get(r.channel) ?? { visits: 0, links: 0 };
    cur.visits += r.visits;
    cur.links += 1;
    byChannelMap.set(r.channel, cur);
  }
  return {
    linkCount: rows.length,
    totalVisits,
    totalUnique,
    visits7d,
    byChannel: Array.from(byChannelMap.entries()).map(([channel, v]) => ({
      channel,
      label: channelMeta(channel).label,
      visits: v.visits,
      links: v.links,
    })),
  };
}

/** 生成短链：可挂已发布条目（自动带标题 / 链接），也可自定义标题与链接 */
export async function createLink(
  input: {
    entryId?: string | null;
    title?: string | null;
    targetUrl?: string | null;
    channel?: string | null;
    platform?: string | null;
  },
  userId: string
): Promise<
  | { ok: true; link: ReferralLink; shortUrl: string }
  | { ok: false; status: number; message: string }
> {
  const db = await getDb();
  let title = (input.title ?? '').trim();
  let targetUrl = (input.targetUrl ?? '').trim();
  let platform = (input.platform ?? '').trim() || null;
  let entryId: string | null = input.entryId?.trim() || null;

  if (entryId) {
    const [entry] = await db.select().from(contentEntries).where(eq(contentEntries.id, entryId)).limit(1);
    if (!entry) return { ok: false, status: 404, message: '条目不存在' };
    if (entry.status !== 'published') {
      return { ok: false, status: 400, message: '只有已发布的条目才能生成分享短链' };
    }
    if (!title) title = entry.title || '路耐内容分享';
    if (!targetUrl && entry.publishedUrl) targetUrl = entry.publishedUrl;
    if (!platform) platform = entry.platform;
  }

  if (!title) title = '路耐户外分享';
  if (title.length > 200) title = title.slice(0, 200);

  const urlCheck = validateTargetUrl(targetUrl);
  if (!urlCheck.ok) return { ok: false, status: 400, message: urlCheck.message };
  targetUrl = urlCheck.url;

  const channel = REFERRAL_CHANNELS.some((c) => c.key === input.channel) ? input.channel! : 'staff';

  // 生成唯一码（最多试 8 次，6 位空间 32^6 ≈ 10 亿，重试即够）
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    const cand = randomCode(6);
    const [dup] = await db
      .select({ id: referralLinks.id })
      .from(referralLinks)
      .where(eq(referralLinks.code, cand))
      .limit(1);
    if (!dup) {
      code = cand;
      break;
    }
  }
  if (!code) return { ok: false, status: 500, message: '短链码生成失败，请重试' };

  const [row] = await db
    .insert(referralLinks)
    .values({
      code,
      entryId,
      platform,
      channel,
      title,
      targetUrl,
      createdBy: userId,
    })
    .returning();
  return { ok: true, link: row, shortUrl: shortLinkUrl(row.code) };
}

export async function deleteLink(id: string, userId: string) {
  const db = await getDb();
  const [row] = await db.select().from(referralLinks).where(eq(referralLinks.id, id)).limit(1);
  if (!row) return { ok: false as const, status: 404, message: '短链不存在' };
  if (row.createdBy && row.createdBy !== userId) {
    return { ok: false as const, status: 403, message: '只有创建人可删除该短链' };
  }
  await db.delete(referralLinks).where(eq(referralLinks.id, id));
  return { ok: true as const };
}

/** 公开跳转用：按 code 取短链 */
export async function getLinkByCode(rawCode: string): Promise<ReferralLink | null> {
  const db = await getDb();
  const code = normalizeCode(rawCode);
  if (!code) return null;
  const [row] = await db.select().from(referralLinks).where(eq(referralLinks.code, code)).limit(1);
  return row ?? null;
}

/** 记一条访问事件（失败不阻塞跳转） */
export async function recordVisit(input: {
  linkId: string;
  visitorKey: string | null;
  ua: string | null;
  referer: string | null;
}) {
  try {
    const db = await getDb();
    await db.insert(referralEvents).values({
      linkId: input.linkId,
      visitorKey: input.visitorKey,
      ua: input.ua?.slice(0, 300) ?? null,
      referer: input.referer?.slice(0, 300) ?? null,
    });
  } catch (err) {
    console.error('[referral] 记录访问事件失败', err);
  }
}

/** 某短链最近事件（详情用） */
export async function listLinkEvents(linkId: string, limit = 20) {
  const db = await getDb();
  return db
    .select()
    .from(referralEvents)
    .where(eq(referralEvents.linkId, linkId))
    .orderBy(desc(referralEvents.createdAt))
    .limit(Math.min(limit, 100));
}

/** 最终跳转地址：目标 + utm */
export function resolveRedirect(link: ReferralLink): string {
  return withUtm(link.targetUrl, link.code, link.channel, link.platform);
}

export { siteBaseUrl, shortLinkUrl };

/** 近 N 天访问趋势（按北京时间日聚合） */
export async function visitTrend(days = 14) {
  const db = await getDb();
  const since = daysAgoIso(days);
  const rows = await db
    .select({
      day: sql<string>`to_char(${referralEvents.createdAt} at time zone 'Asia/Shanghai', 'YYYY-MM-DD')`,
      visits: sql<number>`count(*)::int`,
      uniqueVisitors: sql<number>`count(distinct ${referralEvents.visitorKey})::int`,
    })
    .from(referralEvents)
    .where(gte(referralEvents.createdAt, since))
    .groupBy(sql`1`)
    .orderBy(sql`1`);
  return rows.map((r) => ({
    day: r.day,
    visits: Number(r.visits),
    uniqueVisitors: Number(r.uniqueVisitors),
  }));
}
