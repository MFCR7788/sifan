import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { requireOps } from '@/lib/api-auth';
import { assetStorageDir, isSafeStorageKey } from '@/lib/console/assets';
import { getAsset } from '@/lib/console/assets-repo';

/**
 * M3 素材库 · 读取上传文件
 *
 *   GET /api/console/content/assets/:id/file
 *
 * 只读 uploads/assets/ 下的文件，storageKey 走白名单正则防目录穿越；
 * 需要 ops 权限（素材只在中台内部用，不对外公开）。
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
    if (!asset || !asset.storageKey || !isSafeStorageKey(asset.storageKey)) {
      return NextResponse.json({ error: '文件不存在' }, { status: 404 });
    }
    const buf = await fs.readFile(path.join(assetStorageDir(), asset.storageKey));
    const mime = asset.mime || 'application/octet-stream';
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Length': String(buf.byteLength),
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return NextResponse.json({ error: '文件已丢失' }, { status: 404 });
    }
    console.error('[content/assets/:id/file] 读取失败', err);
    return NextResponse.json({ error: '读取文件失败' }, { status: 500 });
  }
}
