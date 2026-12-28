/**
 * 内容中台 · M4 发布闸门 数据访问层
 *
 *   - 平台账号 CRUD（platform_accounts）
 *   - 发布闸门队列：把「该发的 / 快到点的 / 已过点的 / 无时间」条目一次查出来，
 *     附上发布包文本（entry.body 为空时回退母版拼文）与发布入口
 */

import { getDb } from 'coze-coding-dev-sdk';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import {
  platformAccounts,
  contentEntries,
  contentMasters,
  type PlatformAccount,
  type ContentMaster,
  type ContentEntry,
} from '@/storage/database/shared/schema';
import type { AccountInput } from './publish';
import { buildKitText, resolvePublishUrl, publishNoteOf } from './publish';
import { composeMasterText } from './content-compose';
import type { EntryStatus } from './content-status';
import { addDays, dayStart, todayShanghai } from './content-dates';

/** ── 平台账号 ───────────────────────────────────────── */

export async function listAccounts(platform?: string): Promise<PlatformAccount[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(platformAccounts)
    .where(platform ? eq(platformAccounts.platform, platform) : undefined)
    .orderBy(asc(platformAccounts.platform), asc(platformAccounts.createdAt));
  return rows as PlatformAccount[];
}

export async function createAccount(data: AccountInput, userId: string) {
  const db = await getDb();
  // 设为默认时先取消同平台其它默认（单平台只保留一个默认账号）
  if (data.isDefault) {
    await db
      .update(platformAccounts)
      .set({ isDefault: false, updatedAt: sql`now()` })
      .where(eq(platformAccounts.platform, data.platform as string));
  }
  const [row] = await db
    .insert(platformAccounts)
    .values({
      platform: data.platform as string,
      label: data.label as string,
      accountId: data.accountId ?? null,
      publishUrl: data.publishUrl ?? null,
      isDefault: data.isDefault ?? false,
      note: data.note ?? null,
      createdBy: userId,
    })
    .returning();
  return row as PlatformAccount;
}

export async function updateAccount(id: string, data: AccountInput) {
  const db = await getDb();
  if (data.isDefault && data.platform) {
    await db
      .update(platformAccounts)
      .set({ isDefault: false, updatedAt: sql`now()` })
      .where(eq(platformAccounts.platform, data.platform));
  }
  const [row] = await db
    .update(platformAccounts)
    .set({ ...data, updatedAt: sql`now()` })
    .where(eq(platformAccounts.id, id))
    .returning();
  return (row ?? null) as PlatformAccount | null;
}

export async function deleteAccount(id: string) {
  const db = await getDb();
  await db.delete(platformAccounts).where(eq(platformAccounts.id, id));
}

/** ── 发布闸门 ───────────────────────────────────────── */

/** 闸门里出现的状态：待审也要能看到（提示先去审），草稿/取消不进闸门 */
const GATE_STATUSES: EntryStatus[] = [
  'pending_review',
  'approved',
  'notified',
  'publishing',
  'published',
  'failed',
];

/** 需要人工动作的队列状态（已发布除外） */
const ACTIONABLE: EntryStatus[] = ['approved', 'notified', 'publishing', 'failed'];

export type GateBucket = 'overdue' | 'dueSoon' | 'upcoming' | 'later' | 'unscheduled' | 'published';

export interface GateItem {
  id: string;
  masterId: string;
  platform: string;
  status: EntryStatus;
  title: string;
  hashtags: string[];
  plannedAt: string | null;
  publishedAt: string | null;
  publishedUrl: string | null;
  geoScore: number | null;
  masterTitle: string | null;
  notes: string | null;
  /** 一键复制的发布包文本 */
  kit: string;
  /** 跳转发布后台（账号自定义 URL 优先） */
  publishUrl: string | null;
  /** 无网页发布入口时的提示 */
  publishNote: string | null;
  /** 命中的默认账号（如有） */
  accountLabel: string | null;
  accountId: string | null;
  bucket: GateBucket;
}

export interface GateView {
  now: string;
  today: string;
  dueMinutes: number;
  counts: Record<GateBucket, number> & { actionable: number; awaitingReview: number };
  items: GateItem[];
}

/**
 * 发布闸门队列
 *
 * 分桶（按北京时间）：
 *   overdue     已过计划时间、还没发（不含已发布 / 取消）
 *   dueSoon     now → now+30min 内要发
 *   upcoming    今天剩下的（30 分钟后 → 今天 24:00）
 *   later       明天及以后
 *   unscheduled 该发但没排时间的（approved / notified / publishing / failed）
 *   published   今天已发布（按 publishedAt 或 plannedAt 落在今天）
 */
export async function getGate(now = new Date()): Promise<GateView> {
  const db = await getDb();
  const nowMs = now.getTime();
  const today = todayShanghai();
  const todayStart = dayStart(today).getTime();
  const todayEnd = dayStart(addDays(today, 1)).getTime();
  const dueMs = 30 * 60_000;

  const rows = await db
    .select({ entry: contentEntries, master: contentMasters })
    .from(contentEntries)
    .leftJoin(contentMasters, eq(contentEntries.masterId, contentMasters.id))
    .where(inArray(contentEntries.status, GATE_STATUSES))
    .orderBy(asc(contentEntries.plannedAt))
    .limit(600);

  const accounts = await listAccounts();
  const defaultAccount = new Map<string, PlatformAccount>();
  for (const a of accounts) {
    if (a.isDefault && !defaultAccount.has(a.platform)) defaultAccount.set(a.platform, a);
  }

  const items: GateItem[] = [];
  for (const { entry, master } of rows as { entry: ContentEntry; master: ContentMaster | null }[]) {
    const status = entry.status as EntryStatus;
    const plannedMs = entry.plannedAt ? new Date(entry.plannedAt).getTime() : null;

    let bucket: GateBucket;
    if (status === 'published') {
      const pubMs = entry.publishedAt ? new Date(entry.publishedAt).getTime() : plannedMs ?? 0;
      const inToday = pubMs >= todayStart && pubMs < todayEnd;
      const plannedToday = plannedMs !== null && plannedMs >= todayStart && plannedMs < todayEnd;
      if (!inToday && !plannedToday) continue; // 今天之前已发布的不进闸门
      bucket = 'published';
    } else if (plannedMs === null) {
      // 没排时间：只有「该发未发」的状态进闸门；待审且无时间的在周视图 / 工坊处理
      if (!ACTIONABLE.includes(status)) continue;
      bucket = 'unscheduled';
    } else if (plannedMs < nowMs) {
      bucket = 'overdue';
    } else if (plannedMs <= nowMs + dueMs) {
      bucket = 'dueSoon';
    } else if (plannedMs < todayEnd) {
      bucket = 'upcoming';
    } else {
      bucket = 'later';
    }

    const title = entry.title?.trim() || master?.title || '未命名';
    const body = entry.body?.trim() ? entry.body : master ? composeMasterText(master) : '';
    const hashtags = (entry.hashtags ?? []).filter(Boolean);
    const acc = defaultAccount.get(entry.platform) ?? null;

    items.push({
      id: entry.id,
      masterId: entry.masterId,
      platform: entry.platform,
      status,
      title,
      hashtags,
      plannedAt: entry.plannedAt,
      publishedAt: entry.publishedAt,
      publishedUrl: entry.publishedUrl,
      geoScore: entry.geoScore,
      masterTitle: master?.title ?? null,
      notes: entry.notes,
      kit: buildKitText({ platform: entry.platform, plannedAt: entry.plannedAt, title, body, hashtags }),
      publishUrl: resolvePublishUrl(entry.platform, acc?.publishUrl ?? null),
      publishNote: publishNoteOf(entry.platform),
      accountLabel: acc?.label ?? null,
      accountId: acc?.accountId ?? null,
      bucket,
    });
  }

  // 排序：overdue → dueSoon → upcoming → unscheduled → later → published
  const order: Record<GateBucket, number> = {
    overdue: 0,
    dueSoon: 1,
    upcoming: 2,
    unscheduled: 3,
    later: 4,
    published: 5,
  };
  items.sort((a, b) => {
    const d = order[a.bucket] - order[b.bucket];
    if (d !== 0) return d;
    const ta = a.plannedAt ? new Date(a.plannedAt).getTime() : Number.MAX_SAFE_INTEGER;
    const tb = b.plannedAt ? new Date(b.plannedAt).getTime() : Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });

  const counts: GateView['counts'] = {
    overdue: 0,
    dueSoon: 0,
    upcoming: 0,
    later: 0,
    unscheduled: 0,
    published: 0,
    actionable: 0,
    awaitingReview: 0,
  };
  for (const it of items) {
    counts[it.bucket] += 1;
    if (ACTIONABLE.includes(it.status)) counts.actionable += 1;
    if (it.status === 'pending_review') counts.awaitingReview += 1;
  }

  return { now: now.toISOString(), today, dueMinutes: 30, counts, items };
}
