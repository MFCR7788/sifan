import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { validateEntry } from '@/lib/console/content-validate';
import {
  canTransition,
  ENTRY_TRANSITIONS,
  ENTRY_STATUS_META,
  type EntryStatus,
} from '@/lib/console/content-status';
import { getEntry, updateEntry, deleteEntry } from '@/lib/console/content-repo';

/**
 * M1/M2 · 内容条目详情 / 修改 / 删除
 *
 *   GET    /api/console/content/entries/:id
 *   PATCH  /api/console/content/entries/:id   { title?, body?, hashtags?, plannedAt?, status?, ... }
 *   DELETE /api/console/content/entries/:id
 *
 * ⚠️ status 只能按状态机合法流转（content-status.ts 的 ENTRY_TRANSITIONS）。
 *    非法流转返回 409 并附上 allowedNext，前端可直接提示「下一步能做什么」。
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  try {
    const entry = await getEntry(id);
    if (!entry) return NextResponse.json({ error: '内容条目不存在' }, { status: 404 });
    return NextResponse.json({ entry });
  } catch (err) {
    console.error('[content/entries/:id] 查询失败', err);
    return NextResponse.json({ error: '查询内容条目失败' }, { status: 500 });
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

  const parsed = validateEntry(raw, { partial: true });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    const current = await getEntry(id);
    if (!current) return NextResponse.json({ error: '内容条目不存在' }, { status: 404 });

    // 状态迁移校验
    if (parsed.data.status && parsed.data.status !== current.status) {
      const from = current.status as EntryStatus;
      const to = parsed.data.status;
      if (!canTransition(from, to)) {
        return NextResponse.json(
          {
            error: `状态不能从「${ENTRY_STATUS_META[from]?.label ?? from}」直接改为「${ENTRY_STATUS_META[to]?.label ?? to}」`,
            current: from,
            allowedNext: ENTRY_TRANSITIONS[from] ?? [],
          },
          { status: 409 }
        );
      }
      // 进入已发布：自动补发布时间（用户没显式给时）
      if (to === 'published' && !parsed.data.publishedAt) {
        parsed.data.publishedAt = new Date().toISOString();
      }
    }

    const entry = await updateEntry(id, parsed.data);
    return NextResponse.json({ entry });
  } catch (err) {
    console.error('[content/entries/:id] 更新失败', err);
    return NextResponse.json({ error: '更新内容条目失败' }, { status: 500 });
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
    const current = await getEntry(id);
    if (!current) return NextResponse.json({ error: '内容条目不存在' }, { status: 404 });
    await deleteEntry(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[content/entries/:id] 删除失败', err);
    return NextResponse.json({ error: '删除内容条目失败' }, { status: 500 });
  }
}
