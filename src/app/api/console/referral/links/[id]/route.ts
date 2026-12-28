import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { deleteLink, listLinkEvents } from '@/lib/console/referral-repo';

/**
 * M10 客户裂变 · 单个短链
 *
 *   GET    /api/console/referral/links/:id/events?limit=20   （保留给详情抽屉）
 *   DELETE /api/console/referral/links/:id                   仅创建人可删
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  try {
    const limit = Number(request.nextUrl.searchParams.get('limit') ?? 20) || 20;
    const events = await listLinkEvents(id, limit);
    return NextResponse.json(
      { events: events.map((e) => ({ id: e.id, ua: e.ua, referer: e.referer, createdAt: e.createdAt })) },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[referral/links/:id] 查询事件失败', err);
    return NextResponse.json({ error: '查询访问事件失败' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  try {
    const res = await deleteLink(id, guard.user.id);
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[referral/links/:id] 删除失败', err);
    return NextResponse.json({ error: '删除短链失败' }, { status: 500 });
  }
}
