import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { applyApprovedReview, rejectReview, reopenReview, rewriteRejected } from '@/lib/console/ai-worker';

/**
 * AI 员工 · 单条待审项的审核动作
 *
 *   POST /api/console/ai/review/:id { action: 'approve' | 'reject' | 'reopen' | 'rewrite', note?: string }
 *
 * 动作语义：
 *   approve —— 通过并落库（写 content_masters + content_entries + 排期）
 *   reject  —— 驳回（标记 rejected，附意见）
 *   reopen  —— 把已驳回的项重新放回待审（人工接着改）
 *   rewrite —— AI 按驳回意见重写这一篇，重新送审（需要填过驳回意见）
 *
 * ⚠️ AI 员工自己绝不落库 —— 它只产生待审项，落库必须由人在审核台点「通过并落库」。
 */
/** rewrite 会调模型重写一篇稿子，给足超时 */
export const maxDuration = 120;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) || {};
    const action = String(body.action ?? '');
    const note = typeof body.note === 'string' ? body.note.slice(0, 1000) : undefined;

    if (action === 'reject') {
      const res = await rejectReview(id, { id: guard.user.id, name: guard.user.name }, note);
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }

    if (action === 'reopen') {
      const res = await reopenReview(id, { id: guard.user.id, name: guard.user.name }, note);
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }

    if (action === 'rewrite') {
      // 重写要调模型，可能耗时较久
      const res = await rewriteRejected(id, { id: guard.user.id, name: guard.user.name });
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }

    if (action === 'approve') {
      // 通过即落库：审核是唯一闸门，通过后直接进正式内容库与排期，
      // 避免「通过了还要再点一次」的二次操作摩擦。
      const res = await applyApprovedReview(id, { id: guard.user.id, name: guard.user.name }, note);
      return NextResponse.json(res, { status: res.ok ? 200 : 400 });
    }

    return NextResponse.json({ error: 'action 只能是 approve / reject / reopen / rewrite' }, { status: 400 });
  } catch (err) {
    console.error('[ai/review/:id] 审核失败', err);
    return NextResponse.json({ error: '审核操作失败' }, { status: 500 });
  }
}
