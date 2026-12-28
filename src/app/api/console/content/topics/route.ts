import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { validateTopic } from '@/lib/console/content-validate';
import { listTopics, createTopic, getTopicByWeek } from '@/lib/console/content-repo';

/**
 * M1-4 · 内容主题（周主题）列表 / 新建
 *
 *   GET  /api/console/content/topics?activeOnly=1
 *   POST /api/console/content/topics  { weekStart, title, angle?, mainProduct?, couponTier? }
 *
 * ⚠️ week_start 有唯一约束：同一周只能有一个主题，重复会返回 409。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const sp = request.nextUrl.searchParams;
  try {
    const topics = await listTopics({
      activeOnly: sp.get('activeOnly') === '1',
      limit: Number(sp.get('limit') ?? 50) || 50,
    });
    return NextResponse.json({ topics, count: topics.length });
  } catch (err) {
    console.error('[content/topics] 查询失败', err);
    return NextResponse.json({ error: '查询主题失败' }, { status: 500 });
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

  const parsed = validateTopic(raw, { partial: false });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    // 先查再插：week_start 唯一约束报错信息经 drizzle 包装后形态不稳定，
    // 直接前置判重能给出确定的 409，而不是把 500 甩给前端
    if (parsed.data.weekStart) {
      const exists = await getTopicByWeek(parsed.data.weekStart);
      if (exists) {
        return NextResponse.json(
          { error: `该周（${parsed.data.weekStart}）已有主题：${exists.title}`, existingId: exists.id },
          { status: 409 }
        );
      }
    }
    const topic = await createTopic(
      { ...parsed.data, title: parsed.data.title as string },
      guard.user.id
    );
    return NextResponse.json({ topic }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[content/topics] 创建失败', msg);
    if (/duplicate|unique|23505|constraint/i.test(msg)) {
      return NextResponse.json({ error: '该周已有主题（一周一主题）' }, { status: 409 });
    }
    return NextResponse.json({ error: '创建主题失败' }, { status: 500 });
  }
}
