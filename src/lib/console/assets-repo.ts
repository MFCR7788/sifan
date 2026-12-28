/**
 * 内容中台 · M3 素材库 数据访问层
 *
 * 列表 / 详情 / 新建 / 修改 / 删除 + 引用反查。
 * 引用关系存在 content_entries.mediaIds（jsonb 字符串数组）里，
 * 反查用 jsonb 包含运算 `media_ids @> '["<id>"]'`。
 */

import { getDb } from 'coze-coding-dev-sdk';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import {
  contentAssets,
  contentEntries,
  contentMasters,
  type ContentAsset,
} from '@/storage/database/shared/schema';
import type { AssetInput } from './assets';

export async function listAssets(opts: {
  q?: string;
  kind?: string;
  product?: string;
  platform?: string;
  tag?: string;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  const limit = Math.min(opts.limit ?? 60, 200);
  const offset = Math.max(opts.offset ?? 0, 0);

  const conds = [];
  if (opts.kind) conds.push(eq(contentAssets.kind, opts.kind));
  if (opts.product) conds.push(eq(contentAssets.product, opts.product));
  if (opts.platform) conds.push(eq(contentAssets.platform, opts.platform));
  if (opts.tag) {
    // tags 是 jsonb 数组：@> '["tag"]'
    conds.push(sql`${contentAssets.tags} @> ${JSON.stringify([opts.tag])}::jsonb`);
  }
  if (opts.q?.trim()) {
    // M3 全文检索：按空格拆词，每个词都要命中（词内命中任一字段即可）
    // 检索字段覆盖 标题/备注/产品/颜色/场景/标签/原文件名(存 note)/URL —— 多词 = 求交集
    const tokens = opts.q
      .trim()
      .split(/\s+/)
      .map((t) => t.replace(/[%_]/g, ''))
      .filter(Boolean)
      .slice(0, 6);
    for (const t of tokens) {
      const kw = `%${t}%`;
      conds.push(
        or(
          ilike(contentAssets.title, kw),
          ilike(contentAssets.note, kw),
          ilike(contentAssets.product, kw),
          ilike(contentAssets.color, kw),
          ilike(contentAssets.scene, kw),
          ilike(contentAssets.url, kw),
          sql`${contentAssets.tags}::text ILIKE ${kw}`
        )
      );
    }
  }
  const where = conds.length ? and(...conds) : undefined;

  const [rows, totalRow] = await Promise.all([
    db
      .select()
      .from(contentAssets)
      .where(where)
      .orderBy(desc(contentAssets.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ c: sql<number>`count(*)::int` }).from(contentAssets).where(where),
  ]);

  return {
    items: rows as ContentAsset[],
    total: Number(totalRow[0]?.c ?? 0),
    limit,
    offset,
  };
}

export async function getAsset(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(contentAssets).where(eq(contentAssets.id, id)).limit(1);
  return (row ?? null) as ContentAsset | null;
}

export async function createAsset(
  data: AssetInput & { title: string; storageKey?: string | null; mime?: string | null; sizeBytes?: number | null },
  userId: string
) {
  const db = await getDb();
  const [row] = await db
    .insert(contentAssets)
    .values({
      title: data.title,
      kind: data.kind ?? 'image',
      url: data.url ?? null,
      storageKey: data.storageKey ?? null,
      mime: data.mime ?? null,
      sizeBytes: data.sizeBytes ?? null,
      product: data.product ?? null,
      color: data.color ?? null,
      scene: data.scene ?? null,
      platform: data.platform ?? null,
      tags: data.tags ?? [],
      note: data.note ?? null,
      createdBy: userId,
    })
    .returning();
  return row as ContentAsset;
}

export async function updateAsset(id: string, data: AssetInput) {
  const db = await getDb();
  const [row] = await db
    .update(contentAssets)
    .set({ ...data, updatedAt: sql`now()` })
    .where(eq(contentAssets.id, id))
    .returning();
  return (row ?? null) as ContentAsset | null;
}

export async function deleteAsset(id: string) {
  const db = await getDb();
  await db.delete(contentAssets).where(eq(contentAssets.id, id));
}

export interface AssetUsageRow {
  id: string;
  platform: string;
  status: string;
  title: string | null;
  plannedAt: string | null;
  masterTitle: string | null;
}

/** 引用反查：哪些内容条目把该素材放进了 mediaIds */
export async function listAssetUsage(assetId: string): Promise<AssetUsageRow[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: contentEntries.id,
      platform: contentEntries.platform,
      status: contentEntries.status,
      title: contentEntries.title,
      plannedAt: contentEntries.plannedAt,
      masterTitle: contentMasters.title,
    })
    .from(contentEntries)
    .leftJoin(contentMasters, eq(contentEntries.masterId, contentMasters.id))
    .where(sql`${contentEntries.mediaIds} @> ${JSON.stringify([assetId])}::jsonb`)
    .orderBy(desc(contentEntries.createdAt))
    .limit(100);
  return rows as AssetUsageRow[];
}
