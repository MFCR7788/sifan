/**
 * M11 数据导入 · 数据访问层（content_metrics_daily + import_batches）
 *
 * 导入语义：同一天×同一平台再次导入 = UPSERT 覆盖（batchId 记到最新批次），
 * 不做「追加」—— 手工修正一个数不应该先删再导。
 */

import { getDb } from 'coze-coding-dev-sdk';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import {
  contentMetricsDaily,
  importBatches,
  type ContentMetricsDaily,
  type ImportBatch,
} from '@/storage/database/shared/schema';
import { PLATFORMS } from './platforms';
import { parseMetricsText, type RowError } from './metrics';
import { addDays, todayShanghai } from './content-dates';

export interface ImportResult {
  batchId: string;
  totalRows: number;
  inserted: number;
  updated: number;
  failed: number;
  errors: RowError[];
}

export async function importMetricsText(
  text: string,
  filename: string | null,
  userId: string
): Promise<ImportResult> {
  const db = await getDb();
  const parsed = parseMetricsText(text);
  const rows = parsed.rows;

  // 先落批次记录（即使 0 条有效也留痕，便于排查「为什么没导进去」）
  const [batch] = await db
    .insert(importBatches)
    .values({
      kind: 'metrics',
      filename: filename ? filename.slice(0, 200) : null,
      totalRows: parsed.totalRows,
      inserted: 0,
      updated: 0,
      failed: parsed.errors.length,
      errors: parsed.errors,
      createdBy: userId,
    })
    .returning();
  const batchId = (batch as ImportBatch).id;

  let inserted = 0;
  let updated = 0;

  if (rows.length > 0) {
    // 先查已有键，判断 insert / update（决定计数）
    const dates = [...new Set(rows.map((r) => r.statDate))];
    const existing = await db
      .select({ statDate: contentMetricsDaily.statDate, platform: contentMetricsDaily.platform })
      .from(contentMetricsDaily)
      .where(inArray(contentMetricsDaily.statDate, dates));
    const existingKeys = new Set(existing.map((e: { statDate: string; platform: string }) => `${e.statDate}|${e.platform}`));
    for (const r of rows) {
      if (existingKeys.has(`${r.statDate}|${r.platform}`)) updated += 1;
      else inserted += 1;
    }

    // 分批 UPSERT（≤200 条一批）
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      await db
        .insert(contentMetricsDaily)
        .values(
          chunk.map((r) => ({
            statDate: r.statDate,
            platform: r.platform,
            impressions: r.impressions,
            views: r.views,
            likes: r.likes,
            comments: r.comments,
            shares: r.shares,
            saves: r.saves,
            followers: r.followers,
            leads: r.leads,
            orders: r.orders,
            redemptions: r.redemptions,
            revenue: r.revenue,
            note: r.note,
            batchId,
            createdBy: userId,
          }))
        )
        .onConflictDoUpdate({
          target: [contentMetricsDaily.statDate, contentMetricsDaily.platform],
          set: {
            impressions: sql`excluded.impressions`,
            views: sql`excluded.views`,
            likes: sql`excluded.likes`,
            comments: sql`excluded.comments`,
            shares: sql`excluded.shares`,
            saves: sql`excluded.saves`,
            followers: sql`excluded.followers`,
            leads: sql`excluded.leads`,
            orders: sql`excluded.orders`,
            redemptions: sql`excluded.redemptions`,
            revenue: sql`excluded.revenue`,
            note: sql`excluded.note`,
            batchId: sql`excluded.batch_id`,
            updatedAt: sql`now()`,
          },
        });
    }

    await db
      .update(importBatches)
      .set({ inserted, updated })
      .where(eq(importBatches.id, batchId));
  }

  return {
    batchId,
    totalRows: parsed.totalRows,
    inserted,
    updated,
    failed: parsed.errors.length,
    errors: parsed.errors.slice(0, 50),
  };
}

export async function listBatches(limit = 20): Promise<ImportBatch[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(importBatches)
    .orderBy(desc(importBatches.createdAt))
    .limit(Math.min(limit, 100));
  return rows as ImportBatch[];
}

export async function listMetrics(opts: { from?: string; to?: string; platform?: string; limit?: number } = {}) {
  const db = await getDb();
  const conds = [];
  if (opts.from) conds.push(gte(contentMetricsDaily.statDate, opts.from));
  if (opts.to) conds.push(lte(contentMetricsDaily.statDate, opts.to));
  if (opts.platform) conds.push(eq(contentMetricsDaily.platform, opts.platform));
  const rows = await db
    .select()
    .from(contentMetricsDaily)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(contentMetricsDaily.statDate), asc(contentMetricsDaily.platform))
    .limit(Math.min(opts.limit ?? 200, 2000));
  return rows as ContentMetricsDaily[];
}

/** 昨天是否有指标数据（M9 的「昨日数据未导入」提醒用） */
export async function hasMetricsForDate(date: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .select({ id: contentMetricsDaily.id })
    .from(contentMetricsDaily)
    .where(eq(contentMetricsDaily.statDate, date))
    .limit(1);
  return rows.length > 0;
}

export interface TrafficSummary {
  hasData: boolean;
  latestDate: string | null;
  days: number;
  totals: {
    impressions: number;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    followers: number;
    leads: number;
    orders: number;
    redemptions: number;
    revenue: number;
  };
  daily: {
    date: string;
    views: number;
    leads: number;
    orders: number;
    redemptions: number;
    revenue: number;
  }[];
  byPlatform: {
    platform: string;
    label: string;
    views: number;
    leads: number;
    orders: number;
    revenue: number;
  }[];
}

/** 近 N 天流量与转化汇总（M5 看板用；无数据时 hasData=false） */
export async function getTrafficSummary(days = 7, today = todayShanghai()): Promise<TrafficSummary> {
  const db = await getDb();
  const from = addDays(today, -(days - 1));
  const rows = (await db
    .select()
    .from(contentMetricsDaily)
    .where(and(gte(contentMetricsDaily.statDate, from), lte(contentMetricsDaily.statDate, today)))
    .orderBy(asc(contentMetricsDaily.statDate))) as ContentMetricsDaily[];

  const emptyTotals = {
    impressions: 0,
    views: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    saves: 0,
    followers: 0,
    leads: 0,
    orders: 0,
    redemptions: 0,
    revenue: 0,
  };
  if (rows.length === 0) {
    return { hasData: false, latestDate: null, days, totals: emptyTotals, daily: [], byPlatform: [] };
  }

  const totals = { ...emptyTotals };
  const dayMap = new Map<string, TrafficSummary['daily'][number]>();
  for (let i = 0; i < days; i += 1) {
    const d = addDays(from, i);
    dayMap.set(d, { date: d, views: 0, leads: 0, orders: 0, redemptions: 0, revenue: 0 });
  }
  const platMap = new Map<string, TrafficSummary['byPlatform'][number]>();

  for (const r of rows) {
    totals.impressions += r.impressions;
    totals.views += r.views;
    totals.likes += r.likes;
    totals.comments += r.comments;
    totals.shares += r.shares;
    totals.saves += r.saves;
    totals.followers += r.followers;
    totals.leads += r.leads;
    totals.orders += r.orders;
    totals.redemptions += r.redemptions;
    totals.revenue += r.revenue;

    const d = dayMap.get(r.statDate);
    if (d) {
      d.views += r.views;
      d.leads += r.leads;
      d.orders += r.orders;
      d.redemptions += r.redemptions;
      d.revenue += r.revenue;
    }
    const p = platMap.get(r.platform) ?? {
      platform: r.platform,
      label: PLATFORMS.find((x) => x.key === r.platform)?.label ?? r.platform,
      views: 0,
      leads: 0,
      orders: 0,
      revenue: 0,
    };
    p.views += r.views;
    p.leads += r.leads;
    p.orders += r.orders;
    p.revenue += r.revenue;
    platMap.set(r.platform, p);
  }
  totals.revenue = Math.round(totals.revenue * 100) / 100;

  return {
    hasData: true,
    latestDate: rows[rows.length - 1].statDate,
    days,
    totals,
    daily: [...dayMap.values()],
    byPlatform: [...platMap.values()].sort((a, b) => b.views - a.views),
  };
}
