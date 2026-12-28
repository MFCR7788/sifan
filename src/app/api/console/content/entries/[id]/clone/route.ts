import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { getEntry, createEntry } from '@/lib/console/content-repo';
import { addDays, dayStart, isValidDateTime, isDateStr, weekStartOf, SH_OFFSET_MS } from '@/lib/console/content-dates';

/**
 * M1-6 内容复用 · 克隆一条已有条目为新条目
 *
 *   POST /api/console/content/entries/:id/clone
 *        { plannedAt?: ISO 字符串, weekStart?: 'YYYY-MM-DD', status?: 'draft'|'pending_review' }
 *
 * 目标时间规则：
 *   1. 传了 plannedAt → 直接用它
 *   2. 传了 weekStart → 沿用原条目在「周内第几天 + 几点几分（北京时间）」，落到目标周
 *   3. 都没传 → 原时间 +7 天（原条目未定时则保持未定时）
 *
 * 克隆不复制发布态与巡检分：新条目从 draft（或指定 status）重新开始，
 * notes 留痕「克隆自 …」便于回溯。
 */
function shanghaiParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const s = new Date(d.getTime() + SH_OFFSET_MS);
  const y = s.getUTCFullYear();
  const m = String(s.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(s.getUTCDate()).padStart(2, '0');
  const hh = String(s.getUTCHours()).padStart(2, '0');
  const mi = String(s.getUTCMinutes()).padStart(2, '0');
  return { date: `${y}-${m}-${dd}`, time: `${hh}:${mi}` };
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  try {
    const src = await getEntry(id);
    if (!src) return NextResponse.json({ error: '条目不存在' }, { status: 404 });

    const body = (await request.json().catch(() => ({}))) || {};
    const status = body.status === 'pending_review' ? 'pending_review' : 'draft';

    let plannedAt: string | null = null;
    if (typeof body.plannedAt === 'string' && isValidDateTime(body.plannedAt)) {
      plannedAt = new Date(body.plannedAt).toISOString();
    } else if (typeof body.weekStart === 'string' && isDateStr(body.weekStart)) {
      const ws = weekStartOf(body.weekStart);
      if (src.plannedAt) {
        const p = shanghaiParts(src.plannedAt);
        const srcWeekStart = weekStartOf(p.date);
        const offsetDays = Math.round(
          (dayStart(p.date).getTime() - dayStart(srcWeekStart).getTime()) / 86400_000
        );
        const targetDate = addDays(ws, offsetDays);
        plannedAt = new Date(`${targetDate}T${p.time}:00+08:00`).toISOString();
      } else {
        plannedAt = new Date(`${ws}T10:00:00+08:00`).toISOString();
      }
    } else if (src.plannedAt) {
      plannedAt = new Date(new Date(src.plannedAt).getTime() + 7 * 86400_000).toISOString();
    }

    const created = await createEntry(
      {
        masterId: src.masterId,
        platform: src.platform,
        title: src.title ?? null,
        body: src.body ?? null,
        hashtags: (src.hashtags ?? []) as string[],
        mediaIds: (src.mediaIds ?? []) as string[],
        couponTier: (src.couponTier ?? null) as never,
        status,
        plannedAt,
        notes: `克隆自条目 ${id.slice(0, 8)}（${src.platform}）`,
      },
      guard.user.id
    );

    return NextResponse.json({ entry: created, copiedFrom: id }, { status: 201 });
  } catch (err) {
    console.error('[entries/:id/clone] 克隆失败', err);
    return NextResponse.json({ error: '克隆条目失败' }, { status: 500 });
  }
}
