import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { requireOps } from '@/lib/api-auth';
import { assetStorageDir, isSafeStorageKey, validateAsset } from '@/lib/console/assets';
import { getAsset, updateAsset, deleteAsset } from '@/lib/console/assets-repo';

/**
 * M3 素材库 · 详情 / 修改 / 删除
 *
 *   GET    /api/console/content/assets/:id
 *   PATCH  /api/console/content/assets/:id   { title?, product?, color?, scene?, platform?, tags?, note? }
 *   DELETE /api/console/content/assets/:id   （同时删除落盘文件）
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  try {
    const asset = await getAsset(id);
    if (!asset) return NextResponse.json({ error: '素材不存在' }, { status: 404 });
    return NextResponse.json({ asset });
  } catch (err) {
    console.error('[content/assets/:id] 查询失败', err);
    return NextResponse.json({ error: '查询素材失败' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: '请求体必须是 JSON' }, { status: 400 });
  }
  const parsed = validateAsset(raw, { partial: true });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    const current = await getAsset(id);
    if (!current) return NextResponse.json({ error: '素材不存在' }, { status: 404 });
    const asset = await updateAsset(id, parsed.data);
    return NextResponse.json({ asset });
  } catch (err) {
    console.error('[content/assets/:id] 更新失败', err);
    return NextResponse.json({ error: '更新素材失败' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  try {
    const current = await getAsset(id);
    if (!current) return NextResponse.json({ error: '素材不存在' }, { status: 404 });

    await deleteAsset(id);
    if (current.storageKey && isSafeStorageKey(current.storageKey)) {
      await fs
        .unlink(path.join(assetStorageDir(), current.storageKey))
        .catch(() => {
          /* 文件已不存在时忽略 */
        });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[content/assets/:id] 删除失败', err);
    return NextResponse.json({ error: '删除素材失败' }, { status: 500 });
  }
}
