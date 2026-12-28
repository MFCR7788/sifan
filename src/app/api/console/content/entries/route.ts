import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { validateEntry } from '@/lib/console/content-validate';
import { isPlatformKey } from '@/lib/console/platforms';
import {
  listEntries,
  createEntry,
  createEntriesBulk,
  getMaster,
} from '@/lib/console/content-repo';

/**
 * M1 内容排期 / M2 内容工坊 · 内容条目列表 / 新建
 *
 *   GET  /api/console/content/entries?from=&to=&platform=&status=&masterId=&ownerId=
 *   POST /api/console/content/entries
 *        单条：{ masterId, platform, title?, body?, hashtags?, plannedAt?, status?, ownerId? }
 *        批量：{ masterId, platforms: ['douyin','xiaohongshu',...], plannedAt?, status?, ownerId? }
 *              → 一个母版一次生成 N 个平台的条目（M2 的「母版 → 9 平台」）
 *
 * 批量模式刻意不做「已存在就跳过」的静默合并：重复铺同一平台应由 M1 的
 * 冲突检测提示，而不是悄悄吞掉 —— 排期是人的决定，不是系统的猜测。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const sp = request.nextUrl.searchParams;
  try {
    const entries = await listEntries({
      from: sp.get('from') ?? undefined,
      to: sp.get('to') ?? undefined,
      platform: sp.get('platform') ?? undefined,
      status: sp.get('status') ?? undefined,
      masterId: sp.get('masterId') ?? undefined,
      ownerId: sp.get('ownerId') ?? undefined,
      limit: Number(sp.get('limit') ?? 500) || 500,
    });
    return NextResponse.json({ entries, count: entries.length });
  } catch (err) {
    console.error('[content/entries] 查询失败', err);
    return NextResponse.json({ error: '查询内容条目失败' }, { status: 500 });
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
  if (typeof raw !== 'object' || raw === null) {
    return NextResponse.json({ error: '请求体必须是对象' }, { status: 400 });
  }
  const body = raw as Record<string, unknown>;

  const masterId = typeof body.masterId === 'string' ? body.masterId.trim() : '';
  if (!masterId) return NextResponse.json({ error: 'masterId 必填' }, { status: 400 });

  // 母版必须真实存在，否则外键报错会把 500 暴露给前端
  let master;
  try {
    master = await getMaster(masterId);
  } catch (err) {
    console.error('[content/entries] 查母版失败', err);
    return NextResponse.json({ error: '查询母版失败' }, { status: 500 });
  }
  if (!master) return NextResponse.json({ error: '母版不存在' }, { status: 404 });

  // ── 批量模式：platforms 数组
  if (Array.isArray(body.platforms)) {
    const platforms = body.platforms
      .map((p) => (typeof p === 'string' ? p.trim() : ''))
      .filter(Boolean);

    if (platforms.length === 0) {
      return NextResponse.json({ error: 'platforms 至少要有 1 个平台' }, { status: 400 });
    }
    if (platforms.length !== new Set(platforms).size) {
      return NextResponse.json({ error: 'platforms 里有重复平台' }, { status: 400 });
    }
    const bad = platforms.filter((p) => !isPlatformKey(p));
    if (bad.length) {
      return NextResponse.json({ error: `未注册的平台键：${bad.join('、')}` }, { status: 400 });
    }
    if (platforms.length > 20) {
      return NextResponse.json({ error: '一次最多生成 20 个平台' }, { status: 400 });
    }

    // 公共字段走单条校验（platform 先用第一个占位，随后逐条覆盖）
    const parsed = validateEntry(
      { ...body, platforms: undefined, platform: platforms[0] },
      { partial: false }
    );
    if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

    try {
      const created = await createEntriesBulk(
        platforms.map((platform) => ({
          ...parsed.data,
          masterId,
          platform,
          title: parsed.data.title ?? master.title.slice(0, 200),
        })),
        guard.user.id
      );
      return NextResponse.json({ created, count: created.length }, { status: 201 });
    } catch (err) {
      console.error('[content/entries] 批量创建失败', err);
      return NextResponse.json({ error: '批量创建内容条目失败' }, { status: 500 });
    }
  }

  // ── 单条模式
  const parsed = validateEntry(raw, { partial: false });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    const entry = await createEntry(
      {
        ...parsed.data,
        masterId,
        platform: parsed.data.platform as string,
        title: parsed.data.title ?? master.title.slice(0, 200),
      },
      guard.user.id
    );
    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    console.error('[content/entries] 创建失败', err);
    return NextResponse.json({ error: '创建内容条目失败' }, { status: 500 });
  }
}
