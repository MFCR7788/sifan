import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { getAsset, listAssetUsage } from '@/lib/console/assets-repo';

/**
 * M3 素材库 · 引用反查
 *
 *   GET /api/console/content/assets/:id/usage
 *
 * 返回引用了该素材（content_entries.mediaIds 含此 id）的内容条目。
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
    const entries = await listAssetUsage(id);
    return NextResponse.json({ entries });
  } catch (err) {
    console.error('[content/assets/:id/usage] 查询失败', err);
    return NextResponse.json({ error: '查询素材引用失败' }, { status: 500 });
  }
}
