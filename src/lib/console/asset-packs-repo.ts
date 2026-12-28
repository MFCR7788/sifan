/**
 * M3 素材包 · 数据层
 *
 * 素材包 = 一组素材 id（如「9 图朋友圈包」「品牌 4 色包」「门头场景包」）。
 * 入口：素材库页面选中素材 → 存为素材包；条目挂素材时可一键引用整包。
 */

import { getDb } from 'coze-coding-dev-sdk';
import { desc, eq, inArray } from 'drizzle-orm';
import { assetPacks, contentAssets, type AssetPack } from '@/storage/database/shared/schema';

export interface AssetPackView extends AssetPack {
  assets: { id: string; title: string; kind: string; url: string | null; storageKey: string | null }[];
}

export function validatePackInput(input: { name?: unknown; description?: unknown; assetIds?: unknown }):
  | { ok: true; name: string; description: string | null; assetIds: string[] }
  | { ok: false; message: string } {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) return { ok: false, message: '素材包名称必填' };
  if (name.length > 100) return { ok: false, message: '素材包名称不超过 100 字' };
  const ids = Array.isArray(input.assetIds) ? input.assetIds.filter((x): x is string => typeof x === 'string' && !!x) : [];
  const uniq = Array.from(new Set(ids));
  if (uniq.length === 0) return { ok: false, message: '至少选 1 个素材' };
  if (uniq.length > 50) return { ok: false, message: '一个素材包最多 50 个素材' };
  const description = typeof input.description === 'string' ? input.description.trim() || null : null;
  return { ok: true, name: name.slice(0, 100), description: description?.slice(0, 500) ?? null, assetIds: uniq };
}

export async function listPacks(limit = 60): Promise<AssetPackView[]> {
  const db = await getDb();
  const packs = await db.select().from(assetPacks).orderBy(desc(assetPacks.createdAt)).limit(Math.min(limit, 100));
  if (packs.length === 0) return [];
  const allIds = Array.from(new Set(packs.flatMap((p) => (Array.isArray(p.assetIds) ? p.assetIds : []))));
  const assets = allIds.length
    ? await db
        .select({
          id: contentAssets.id,
          title: contentAssets.title,
          kind: contentAssets.kind,
          url: contentAssets.url,
          storageKey: contentAssets.storageKey,
        })
        .from(contentAssets)
        .where(inArray(contentAssets.id, allIds))
    : [];
  const map = new Map(assets.map((a) => [a.id, a]));
  return packs.map((p) => ({
    ...p,
    assets: (Array.isArray(p.assetIds) ? p.assetIds : [])
      .map((id) => map.get(id))
      .filter((x): x is NonNullable<typeof x> => !!x),
  }));
}

export async function createPack(
  data: { name?: unknown; description?: unknown; assetIds?: unknown },
  userId: string
): Promise<{ ok: true; pack: AssetPackView } | { ok: false; status: number; message: string }> {
  const v = validatePackInput(data);
  if (!v.ok) return { ok: false, status: 400, message: v.message };
  const db = await getDb();
  const found = await db
    .select({
      id: contentAssets.id,
      title: contentAssets.title,
      kind: contentAssets.kind,
      url: contentAssets.url,
      storageKey: contentAssets.storageKey,
    })
    .from(contentAssets)
    .where(inArray(contentAssets.id, v.assetIds));
  const foundMap = new Map(found.map((f) => [f.id, f]));
  const missing = v.assetIds.filter((id) => !foundMap.has(id));
  if (missing.length > 0) {
    return { ok: false, status: 404, message: `以下素材不存在：${missing.slice(0, 5).join(', ')}` };
  }
  const [row] = await db
    .insert(assetPacks)
    .values({
      name: v.name,
      description: v.description,
      assetIds: v.assetIds,
      createdBy: userId,
    })
    .returning();
  // 与列表接口保持同一返回形状（带已解析的 assets），前端可直接插入列表无需二次拉取
  const pack: AssetPackView = {
    ...row,
    assets: v.assetIds.map((id) => foundMap.get(id)).filter((x): x is NonNullable<typeof x> => !!x),
  };
  return { ok: true, pack };
}

export async function deletePack(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(assetPacks).where(eq(assetPacks.id, id)).limit(1);
  if (!row) return { ok: false as const, status: 404, message: '素材包不存在' };
  await db.delete(assetPacks).where(eq(assetPacks.id, id));
  return { ok: true as const };
}
