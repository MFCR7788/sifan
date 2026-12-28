import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { suggestAssetMeta } from '@/lib/console/assets';

/**
 * M3 智能分类（规则打标）· 按文件名 / 标题给出建议字段
 *
 *   GET /api/console/content/assets/suggest?filename=门店门头_雾灰.jpg&title=
 *       → { suggestion: { kind, product, color, scene, platform, tags, hits } }
 *
 * 只是建议：上传表单预填，运营可改。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const sp = request.nextUrl.searchParams;
  const filename = sp.get('filename') || '';
  const title = sp.get('title') || '';
  const suggestion = suggestAssetMeta(filename, title);
  return NextResponse.json({ suggestion }, { headers: { 'Cache-Control': 'no-store' } });
}
