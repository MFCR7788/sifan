import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { generateDraft, listDraftProducts } from '@/lib/console/draft';
import { brandVarsMap } from '@/lib/console/brand-vars';

/**
 * M2-4 初稿生成
 *
 *   GET  /api/console/content/draft            → { products } 可选产品清单
 *   POST /api/console/content/draft            { productSlug?, angle?, audience? }
 *        → { draft: GeneratedDraft, product }
 *
 * 数字全部来自产品库与事实源，不调用外部模型；生成后进编辑器可改可巡检。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  return NextResponse.json({ products: listDraftProducts() });
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const body = (await request.json().catch(() => ({}))) || {};
    const vars = await brandVarsMap();
    const draft = generateDraft(
      {
        productSlug: typeof body.productSlug === 'string' ? body.productSlug : undefined,
        angle: typeof body.angle === 'string' ? body.angle : undefined,
        audience: typeof body.audience === 'string' ? body.audience : undefined,
      },
      vars
    );
    return NextResponse.json({ draft });
  } catch (err) {
    console.error('[content/draft] 生成失败', err);
    return NextResponse.json({ error: '生成初稿失败' }, { status: 500 });
  }
}
