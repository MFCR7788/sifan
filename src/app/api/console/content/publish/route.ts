import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { getGate } from '@/lib/console/publish-repo';

/**
 * M4 发布闸门 · 闸门队列
 *
 *   GET /api/console/content/publish
 *
 * 返回分桶队列（overdue / dueSoon / upcoming / later / unscheduled / published），
 * 每条带发布包文本（kit）与发布后台入口（publishUrl）。只读，不产生副作用；
 * 状态推进仍走 PATCH /api/console/content/entries/:id（状态机统一在那一处校验）。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const gate = await getGate();
    return NextResponse.json(gate);
  } catch (err) {
    console.error('[content/publish] 查询闸门失败', err);
    return NextResponse.json({ error: '查询发布闸门失败' }, { status: 500 });
  }
}
