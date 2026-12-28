/**
 * 内容中台 · M5 数据看板 聚合层
 *
 * 不新开统计表：全部从现有 content_* / platform_accounts / content_assets 现算。
 * 条目量级目前是几十条，全量拉出来在 JS 里分桶比写一堆 SQL 更好维护；
 * 条目超过 ~5000 条时应改为 SQL 聚合（本文件顶部已把聚合口径写清楚，迁移成本低）。
 *
 * 口径（全部北京时间）：
 *   今日计划      plannedAt 落在今天的条目（不含已取消）
 *   今日已发布    status=published 且 publishedAt 或 plannedAt 落在今天
 *   今日待发布    今日计划里还没发、也没取消/失败的
 *   今日失败      今日计划里 status=failed
 *   已过时未发    plannedAt < now 且状态属于 已审/已提醒/发布中/失败
 */

import { getDb } from 'coze-coding-dev-sdk';
import { sql } from 'drizzle-orm';
import {
  contentEntries,
  contentMasters,
  contentAssets,
  platformAccounts,
  contentTopics,
} from '@/storage/database/shared/schema';
import { PLATFORMS } from './platforms';
import { addDays, dayStart, todayShanghai, weekDays, weekStartOf, weekdayLabel } from './content-dates';
import { getTrafficSummary, type TrafficSummary } from './metrics-repo';

export interface PlatformStat {
  platform: string;
  label: string;
  weekPlanned: number;
  weekPublished: number;
  published: number;
}

export interface DayStat {
  date: string;
  label: string;
  isToday: boolean;
  planned: number;
  published: number;
}

export interface RecentItem {
  id: string;
  platform: string;
  title: string | null;
  publishedAt: string | null;
  publishedUrl: string | null;
}

export interface DashboardSummary {
  generatedAt: string;
  today: string;
  weekStart: string;
  weekEnd: string;
  todayStats: {
    planned: number;
    published: number;
    pending: number;
    failed: number;
    overdue: number;
  };
  weekStats: {
    planned: number;
    published: number;
    completionRate: number;
  };
  platforms: PlatformStat[];
  days: DayStat[];
  totals: {
    masters: number;
    entries: number;
    assets: number;
    accounts: number;
    topics: number;
  };
  geo: {
    masterChecked: number;
    masterAvg: number | null;
    entryChecked: number;
    entryAvg: number | null;
    below75: number;
  };
  recentPublished: RecentItem[];
  failedItems: { id: string; platform: string; title: string | null; plannedAt: string | null }[];
  /** M11 导入的流量与转化（近 7 天；无数据时 hasData=false） */
  traffic: TrafficSummary;
}

const ACTIONABLE = ['approved', 'notified', 'publishing', 'failed'];

export async function getDashboardSummary(now = new Date()): Promise<DashboardSummary> {
  const db = await getDb();
  const today = todayShanghai();
  const weekStart = weekStartOf(today);
  const allWeekDays = weekDays(weekStart);
  const todayStart = dayStart(today).getTime();
  const todayEnd = dayStart(addDays(today, 1)).getTime();
  const weekEndExcl = dayStart(addDays(weekStart, 7)).getTime();
  const weekStartMs = dayStart(weekStart).getTime();
  const nowMs = now.getTime();

  const [entryRows, mastersCount, mastersGeo, assetsCount, accountsCount, topicsCount, traffic] =
    await Promise.all([
      db
        .select({
          id: contentEntries.id,
          platform: contentEntries.platform,
          status: contentEntries.status,
          title: contentEntries.title,
          plannedAt: contentEntries.plannedAt,
          publishedAt: contentEntries.publishedAt,
          publishedUrl: contentEntries.publishedUrl,
          geoScore: contentEntries.geoScore,
        })
        .from(contentEntries)
        .limit(5000),
      db.select({ c: sql<number>`count(*)::int` }).from(contentMasters),
      db
        .select({ score: contentMasters.geoScore })
        .from(contentMasters)
        .where(sql`${contentMasters.geoScore} IS NOT NULL`),
      db.select({ c: sql<number>`count(*)::int` }).from(contentAssets),
      db.select({ c: sql<number>`count(*)::int` }).from(platformAccounts),
      db.select({ c: sql<number>`count(*)::int` }).from(contentTopics),
      getTrafficSummary(7, today),
    ]);

  type Row = (typeof entryRows)[number];
  const list = entryRows as Row[];

  const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : null);
  const inToday = (v: number | null) => v !== null && v >= todayStart && v < todayEnd;

  // ── 今日 ──────────────────────────────────────────────
  let planned = 0;
  let published = 0;
  let pending = 0;
  let failedToday = 0;
  let overdue = 0;
  const failedItems: DashboardSummary['failedItems'] = [];

  for (const e of list) {
    if (e.status === 'cancelled') continue;
    const p = ms(e.plannedAt);
    if (inToday(p)) {
      planned += 1;
      if (e.status === 'published') published += 1;
      else if (e.status === 'failed') failedToday += 1;
      else if (e.status !== 'cancelled') pending += 1;
      if (e.status === 'failed' && failedItems.length < 5) {
        failedItems.push({ id: e.id, platform: e.platform, title: e.title, plannedAt: e.plannedAt });
      }
    }
    if (p !== null && p < nowMs && ACTIONABLE.includes(e.status)) overdue += 1;
  }

  // ── 本周（周一 → 周日） ───────────────────────────────
  let weekPlanned = 0;
  let weekPublished = 0;
  const dayMap = new Map<string, { planned: number; published: number }>();
  for (const d of allWeekDays) dayMap.set(d, { planned: 0, published: 0 });

  for (const e of list) {
    if (e.status === 'cancelled') continue;
    const p = ms(e.plannedAt);
    if (p !== null && p >= weekStartMs && p < weekEndExcl) {
      weekPlanned += 1;
      const dstr = allWeekDays.find((d) => p >= dayStart(d).getTime() && p < dayStart(addDays(d, 1)).getTime());
      if (e.status === 'published') weekPublished += 1;
      if (dstr) {
        const cur = dayMap.get(dstr)!;
        cur.planned += 1;
        if (e.status === 'published') cur.published += 1;
      }
    }
  }

  const days: DayStat[] = allWeekDays.map((d) => ({
    date: d,
    label: weekdayLabel(d),
    isToday: d === today,
    planned: dayMap.get(d)?.planned ?? 0,
    published: dayMap.get(d)?.published ?? 0,
  }));

  // ── 分平台（本周） ─────────────────────────────────────
  const platformStats = new Map<string, { planned: number; published: number; total: number }>();
  for (const e of list) {
    if (e.status === 'cancelled') continue;
    const p = ms(e.plannedAt);
    const cur = platformStats.get(e.platform) ?? { planned: 0, published: 0, total: 0 };
    cur.total += 1;
    if (p !== null && p >= weekStartMs && p < weekEndExcl) {
      cur.planned += 1;
      if (e.status === 'published') cur.published += 1;
    }
    platformStats.set(e.platform, cur);
  }

  const platforms: PlatformStat[] = PLATFORMS.map((p) => {
    const s = platformStats.get(p.key);
    return {
      platform: p.key,
      label: p.label,
      weekPlanned: s?.planned ?? 0,
      weekPublished: s?.published ?? 0,
      published: s?.published ?? 0,
    };
  });

  // ── GEO ──────────────────────────────────────────────
  const mScores = (mastersGeo as { score: number | null }[])
    .map((r) => r.score)
    .filter((s): s is number => typeof s === 'number');
  const eScores = list
    .map((e) => e.geoScore)
    .filter((s): s is number => typeof s === 'number');
  const avg = (arr: number[]) =>
    arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null;

  // ── 最近发布 ──────────────────────────────────────────
  const recentPublished: RecentItem[] = list
    .filter((e) => e.status === 'published')
    .sort((a, b) => {
      const ta = ms(a.publishedAt) ?? ms(a.plannedAt) ?? 0;
      const tb = ms(b.publishedAt) ?? ms(b.plannedAt) ?? 0;
      return tb - ta;
    })
    .slice(0, 6)
    .map((e) => ({
      id: e.id,
      platform: e.platform,
      title: e.title,
      publishedAt: e.publishedAt ?? e.plannedAt,
      publishedUrl: e.publishedUrl,
    }));

  return {
    generatedAt: now.toISOString(),
    today,
    weekStart,
    weekEnd: allWeekDays[allWeekDays.length - 1],
    todayStats: { planned, published, pending, failed: failedToday, overdue },
    weekStats: {
      planned: weekPlanned,
      published: weekPublished,
      completionRate: weekPlanned ? Math.round((weekPublished / weekPlanned) * 100) : 0,
    },
    platforms,
    days,
    totals: {
      masters: Number((mastersCount as { c: number }[])[0]?.c ?? 0),
      entries: list.length,
      assets: Number((assetsCount as { c: number }[])[0]?.c ?? 0),
      accounts: Number((accountsCount as { c: number }[])[0]?.c ?? 0),
      topics: Number((topicsCount as { c: number }[])[0]?.c ?? 0),
    },
    geo: {
      masterChecked: mScores.length,
      masterAvg: avg(mScores),
      entryChecked: eScores.length,
      entryAvg: avg(eScores),
      below75: mScores.filter((s) => s < 75).length + eScores.filter((s) => s < 75).length,
    },
    recentPublished,
    failedItems,
    traffic,
  };
}
