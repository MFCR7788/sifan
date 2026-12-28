import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { validateTopic } from '@/lib/console/content-validate';
import { updateTopic, deleteTopic, getTopicByWeek } from '@/lib/console/content-repo';

/**
 * M1-4 · 周主题修改 / 删除
 *
 *   PATCH  /api/console/content/topics/:id
 *   DELETE /api/console/content/topics/:id
 *
 * 删除主题不会删除该周的母版与条目（外键是 ON DELETE SET NULL）。
 */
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

  const parsed = validateTopic(raw, { partial: true });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    if (parsed.data.weekStart) {
      const exists = await getTopicByWeek(parsed.data.weekStart);
      if (exists && exists.id !== id) {
        return NextResponse.json(
          { error: `该周（${parsed.data.weekStart}）已有主题：${exists.title}`, existingId: exists.id },
          { status: 409 }
        );
      }
    }
    const topic = await updateTopic(id, parsed.data);
    if (!topic) return NextResponse.json({ error: '主题不存在' }, { status: 404 });
    return NextResponse.json({ topic });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[content/topics/:id] 更新失败', msg);
    if (/duplicate|unique|23505|constraint/i.test(msg)) {
      return NextResponse.json({ error: '该周已有主题（一周一主题）' }, { status: 409 });
    }
    return NextResponse.json({ error: '更新主题失败' }, { status: 500 });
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
    await deleteTopic(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[content/topics/:id] 删除失败', err);
    return NextResponse.json({ error: '删除主题失败' }, { status: 500 });
  }
}
