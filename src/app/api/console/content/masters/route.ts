import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { validateMaster } from '@/lib/console/content-validate';
import { listMasters, createMaster } from '@/lib/console/content-repo';

/**
 * M2 内容工坊 · 母版列表 / 新建
 *
 *   GET  /api/console/content/masters?status=&topicId=&q=&limit=&offset=
 *   POST /api/console/content/masters  { title, hook?, keyData?, scenarios?, faqs?, ... }
 *
 * 判定逻辑无状态，直接查库；失败不吞错，500 带日志。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const sp = request.nextUrl.searchParams;
  try {
    const data = await listMasters({
      status: sp.get('status') ?? undefined,
      topicId: sp.get('topicId') ?? undefined,
      q: sp.get('q') ?? undefined,
      limit: Number(sp.get('limit') ?? 30) || 30,
      offset: Number(sp.get('offset') ?? 0) || 0,
    });
    return NextResponse.json({ ...data });
  } catch (err) {
    console.error('[content/masters] 查询失败', err);
    return NextResponse.json({ error: '查询母版失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: '请求体必须是 JSON' }, { status: 400 });
  }

  const parsed = validateMaster(raw, { partial: false });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    const master = await createMaster(
      parsed.data as Parameters<typeof createMaster>[0],
      guard.user.id
    );
    return NextResponse.json({ master }, { status: 201 });
  } catch (err) {
    console.error('[content/masters] 创建失败', err);
    return NextResponse.json({ error: '创建母版失败' }, { status: 500 });
  }
}
