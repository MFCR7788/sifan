/**
 * 内容中台 · 数据访问层（M1 周排期 / M2 内容工坊）
 *
 * 接口层只做「鉴权 → 校验 → 调这里 → 包装响应」，SQL 与事务都在本文件。
 * 所有列表查询都带 limit 上限，避免一次拉爆中台。
 */

import { getDb } from 'coze-coding-dev-sdk';
import { and, asc, desc, eq, gte, ilike, inArray, lt, or, sql } from 'drizzle-orm';
import {
  contentTopics,
  contentMasters,
  contentEntries,
  type ContentTopic,
  type ContentMaster,
  type ContentEntry,
} from '@/storage/database/shared/schema';
import type { MasterInput, EntryInput, TopicInput } from './content-validate';
import { OCCUPYING_STATUSES, type EntryStatus } from './content-status';
import { weekDays, weekStartOf, shanghaiDateStr, addDays, weekdayLabel } from './content-dates';

/** ── 周主题 ─────────────────────────────────────────── */

export async function listTopics(opts: { limit?: number; activeOnly?: boolean } = {}) {
  const db = await getDb();
  const limit = Math.min(opts.limit ?? 50, 200);
  const conds = [];
  if (opts.activeOnly) conds.push(eq(contentTopics.isActive, true));
  const rows: ContentTopic[] = await db
    .select()
    .from(contentTopics)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(contentTopics.weekStart), desc(contentTopics.createdAt))
    .limit(limit);
  return rows;
}

export async function getTopicByWeek(weekStart: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(contentTopics)
    .where(eq(contentTopics.weekStart, weekStart))
    .limit(1);
  return (row ?? null) as ContentTopic | null;
}

export async function createTopic(data: TopicInput & { title: string }, userId: string) {
  const db = await getDb();
  const [row] = await db
    .insert(contentTopics)
    .values({ ...data, createdBy: userId })
    .returning();
  return row as ContentTopic;
}

export async function updateTopic(id: string, data: TopicInput) {
  const db = await getDb();
  const [row] = await db
    .update(contentTopics)
    .set({ ...data, updatedAt: sql`now()` })
    .where(eq(contentTopics.id, id))
    .returning();
  return (row ?? null) as ContentTopic | null;
}

export async function deleteTopic(id: string) {
  const db = await getDb();
  await db.delete(contentTopics).where(eq(contentTopics.id, id));
}

/** ── 母版 ───────────────────────────────────────────── */

export interface MasterListRow {
  id: string;
  title: string;
  hook: string | null;
  status: string;
  geoScore: number | null;
  productSku: string | null;
  topicId: string | null;
  brand: string;
  createdAt: string;
  updatedAt: string | null;
  entryCount: number;
}

export async function listMasters(opts: {
  status?: string;
  topicId?: string;
  q?: string;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  const limit = Math.min(opts.limit ?? 30, 100);
  const offset = Math.max(opts.offset ?? 0, 0);

  const conds = [];
  if (opts.status) conds.push(eq(contentMasters.status, opts.status));
  if (opts.topicId) conds.push(eq(contentMasters.topicId, opts.topicId));
  if (opts.q?.trim()) {
    const kw = `%${opts.q.trim().replace(/[%_]/g, '')}%`;
    conds.push(or(ilike(contentMasters.title, kw), ilike(contentMasters.hook, kw)));
  }
  const where = conds.length ? and(...conds) : undefined;

  const rows = await db
    .select({
      id: contentMasters.id,
      title: contentMasters.title,
      hook: contentMasters.hook,
      status: contentMasters.status,
      geoScore: contentMasters.geoScore,
      productSku: contentMasters.productSku,
      topicId: contentMasters.topicId,
      brand: contentMasters.brand,
      createdAt: contentMasters.createdAt,
      updatedAt: contentMasters.updatedAt,
    })
    .from(contentMasters)
    .where(where)
    .orderBy(desc(contentMasters.createdAt))
    .limit(limit)
    .offset(offset);

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(contentMasters)
    .where(where);

  // 条目数单独聚合：相关子查询里 drizzle 的 ${table.id} 插值不会解析成
  // 列引用（实测恒为 0），改成「按 masterId 分组 count 再合并」更可靠
  const ids = rows.map((r: { id: string }) => r.id);
  const counts = new Map<string, number>();
  if (ids.length > 0) {
    const grouped = await db
      .select({ masterId: contentEntries.masterId, n: sql<number>`count(*)::int` })
      .from(contentEntries)
      .where(inArray(contentEntries.masterId, ids))
      .groupBy(contentEntries.masterId);
    for (const g of grouped as { masterId: string; n: number }[]) {
      counts.set(g.masterId, Number(g.n ?? 0));
    }
  }

  return {
    items: rows.map((r: { id: string }) => ({
      ...r,
      entryCount: counts.get(r.id) ?? 0,
    })) as MasterListRow[],
    total: Number(count ?? 0),
    limit,
    offset,
  };
}

export async function getMaster(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(contentMasters).where(eq(contentMasters.id, id)).limit(1);
  return (row ?? null) as ContentMaster | null;
}

export async function createMaster(data: MasterInput & { title: string }, userId: string) {
  const db = await getDb();
  const [row] = await db
    .insert(contentMasters)
    .values({ ...data, createdBy: userId })
    .returning();
  return row as ContentMaster;
}

export async function updateMaster(id: string, data: MasterInput) {
  const db = await getDb();
  const [row] = await db
    .update(contentMasters)
    .set({ ...data, updatedAt: sql`now()` })
    .where(eq(contentMasters.id, id))
    .returning();
  return (row ?? null) as ContentMaster | null;
}

export async function deleteMaster(id: string) {
  const db = await getDb();
  // 条目随外键 ON DELETE CASCADE 一并删除，这里返回条数供上层提示
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(contentEntries)
    .where(eq(contentEntries.masterId, id));
  await db.delete(contentMasters).where(eq(contentMasters.id, id));
  return Number(count ?? 0);
}

/** ── 内容条目 ───────────────────────────────────────── */

export interface EntryListRow extends ContentEntry {
  masterTitle?: string | null;
}

export async function listEntries(opts: {
  from?: string;
  to?: string;
  platform?: string;
  status?: string;
  masterId?: string;
  ownerId?: string;
  limit?: number;
}) {
  const db = await getDb();
  const limit = Math.min(opts.limit ?? 500, 1000);
  const conds = [];
  if (opts.from) conds.push(gte(contentEntries.plannedAt, opts.from));
  if (opts.to) conds.push(lt(contentEntries.plannedAt, opts.to));
  if (opts.platform) conds.push(eq(contentEntries.platform, opts.platform));
  if (opts.status) conds.push(eq(contentEntries.status, opts.status));
  if (opts.masterId) conds.push(eq(contentEntries.masterId, opts.masterId));
  if (opts.ownerId) conds.push(eq(contentEntries.ownerId, opts.ownerId));

  const rows = await db
    .select({
      id: contentEntries.id,
      masterId: contentEntries.masterId,
      platform: contentEntries.platform,
      title: contentEntries.title,
      body: contentEntries.body,
      hashtags: contentEntries.hashtags,
      mediaIds: contentEntries.mediaIds,
      couponTier: contentEntries.couponTier,
      status: contentEntries.status,
      plannedAt: contentEntries.plannedAt,
      publishedAt: contentEntries.publishedAt,
      publishedUrl: contentEntries.publishedUrl,
      geoScore: contentEntries.geoScore,
      geoDetail: contentEntries.geoDetail,
      geoCheckedAt: contentEntries.geoCheckedAt,
      ownerId: contentEntries.ownerId,
      notes: contentEntries.notes,
      createdBy: contentEntries.createdBy,
      createdAt: contentEntries.createdAt,
      updatedAt: contentEntries.updatedAt,
      masterTitle: contentMasters.title,
    })
    .from(contentEntries)
    .leftJoin(contentMasters, eq(contentEntries.masterId, contentMasters.id))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(contentEntries.plannedAt), asc(contentEntries.createdAt))
    .limit(limit);

  return rows as EntryListRow[];
}

export async function getEntry(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(contentEntries).where(eq(contentEntries.id, id)).limit(1);
  return (row ?? null) as ContentEntry | null;
}

export async function createEntry(data: EntryInput & { masterId: string; platform: string }, userId: string) {
  const db = await getDb();
  const [row] = await db
    .insert(contentEntries)
    .values({ ...data, createdBy: userId })
    .returning();
  return row as ContentEntry;
}

export async function createEntriesBulk(
  rows: (EntryInput & { masterId: string; platform: string })[],
  userId: string
) {
  if (rows.length === 0) return [] as ContentEntry[];
  const db = await getDb();
  const out = await db
    .insert(contentEntries)
    .values(rows.map((r) => ({ ...r, createdBy: userId })))
    .returning();
  return out as ContentEntry[];
}

export async function updateEntry(id: string, data: EntryInput) {
  const db = await getDb();
  const [row] = await db
    .update(contentEntries)
    .set({ ...data, updatedAt: sql`now()` })
    .where(eq(contentEntries.id, id))
    .returning();
  return (row ?? null) as ContentEntry | null;
}

export async function deleteEntry(id: string) {
  const db = await getDb();
  await db.delete(contentEntries).where(eq(contentEntries.id, id));
}

/** ── 周视图 ─────────────────────────────────────────── */

export interface WeekConflict {
  type: 'same_slot' | 'overdue';
  date: string;
  platform: string;
  message: string;
  entryIds: string[];
}

export interface WeekView {
  weekStart: string;
  weekEnd: string;
  today: string;
  /** 翻周锚点（周一日期） */
  nav: { prev: string; next: string };
  days: { date: string; label: string; isToday: boolean }[];
  topic: ContentTopic | null;
  entries: EntryListRow[];
  /** grid[date][platform] = entryId[] */
  grid: Record<string, Record<string, string[]>>;
  stats: {
    total: number;
    byStatus: Record<string, number>;
    byPlatform: Record<string, number>;
    conflicts: WeekConflict[];
  };
}

/**
 * 组装周视图数据
 *
 * 入参 date 任意一天，自动取所在周周一。
 * 时区：grid 的日期键按 Asia/Shanghai 计算（plannedAt 为 UTC 存储）。
 */
export async function buildWeekView(date: string, today: string): Promise<WeekView> {
  const weekStart = weekStartOf(date);
  const ds = weekDays(weekStart);
  const weekEnd = ds[6];
  const from = `${weekStart}T00:00:00+08:00`;
  const to = `${addDays(weekEnd, 1)}T00:00:00+08:00`;

  const [topic, entries] = await Promise.all([
    getTopicByWeek(weekStart),
    listEntries({ from, to, limit: 500 }),
  ]);

  const grid: Record<string, Record<string, string[]>> = {};
  for (const d of ds) grid[d] = {};

  const byStatus: Record<string, number> = {};
  const byPlatform: Record<string, number> = {};

  for (const e of entries) {
    if (!e.plannedAt) continue;
    const d = shanghaiDateStr(e.plannedAt);
    if (!grid[d]) grid[d] = {};
    (grid[d][e.platform] ??= []).push(e.id);
    byStatus[e.status] = (byStatus[e.status] ?? 0) + 1;
    byPlatform[e.platform] = (byPlatform[e.platform] ?? 0) + 1;
  }

  // ── 冲突检测（M1-5）
  const conflicts: WeekConflict[] = [];
  const now = Date.now();

  // 1) 同平台同一小时 >1 条占用态
  const slotBuckets = new Map<string, EntryListRow[]>();
  for (const e of entries) {
    if (!e.plannedAt) continue;
    if (!OCCUPYING_STATUSES.includes(e.status as EntryStatus)) continue;
    const d = new Date(e.plannedAt);
    const key = `${e.platform}|${shanghaiDateStr(d)}|${new Date(d.getTime() + 8 * 3600_000).getUTCHours()}`;
    const bucket = slotBuckets.get(key);
    if (bucket) bucket.push(e);
    else slotBuckets.set(key, [e]);
  }
  for (const [key, list] of slotBuckets) {
    if (list.length < 2) continue;
    const [platform, date, hour] = key.split('|');
    conflicts.push({
      type: 'same_slot',
      date,
      platform,
      message: `${date} ${hour}:00 同一平台排了 ${list.length} 条`,
      entryIds: list.map((x) => x.id),
    });
  }

  // 2) 已过计划时间仍未发布
  for (const e of entries) {
    if (!e.plannedAt) continue;
    if (e.status === 'published' || e.status === 'cancelled' || e.status === 'failed') continue;
    if (new Date(e.plannedAt).getTime() < now) {
      conflicts.push({
        type: 'overdue',
        date: shanghaiDateStr(e.plannedAt),
        platform: e.platform,
        message: `「${e.title ?? e.masterTitle ?? '未命名'}」计划时间已过，仍为「${e.status}」`,
        entryIds: [e.id],
      });
    }
  }

  return {
    weekStart,
    weekEnd,
    today,
    nav: { prev: addDays(weekStart, -7), next: addDays(weekStart, 7) },
    days: ds.map((d) => ({ date: d, label: weekdayLabel(d), isToday: d === today })),
    topic,
    entries,
    grid,
    stats: {
      total: entries.length,
      byStatus,
      byPlatform,
      conflicts,
    },
  };
}

/** 写入母版 GEO 巡检结果（score / 明细 / 巡检时间） */
export async function saveMasterGeo(
  id: string,
  score: number,
  detail: unknown
) {
  const db = await getDb();
  const [row] = await db
    .update(contentMasters)
    .set({
      geoScore: score,
      geoDetail: detail,
      geoCheckedAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .where(eq(contentMasters.id, id))
    .returning();
  return (row ?? null) as ContentMaster | null;
}

/** 写入条目 GEO 巡检结果 */
export async function saveEntryGeo(id: string, score: number, detail: unknown) {
  const db = await getDb();
  const [row] = await db
    .update(contentEntries)
    .set({
      geoScore: score,
      geoDetail: detail,
      geoCheckedAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .where(eq(contentEntries.id, id))
    .returning();
  return (row ?? null) as ContentEntry | null;
}
