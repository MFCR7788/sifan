import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { buildWeekView } from '@/lib/console/content-repo';
import { todayShanghai, isDateStr } from '@/lib/console/content-dates';

/**
 * M1 内容排期 · 周视图
 *
 *   GET /api/console/content/week?start=YYYY-MM-DD
 *
 *   start 可传任意一天（自动归到该周周一）；不传取本周。
 *
 * 返回：
 *   { weekStart, weekEnd, days[7], topic|null, entries[], grid, stats }
 *   grid[date][platform] = entryId[]   ← 7 天 × 9 平台的定位坐标
 *   stats.conflicts = [{ type: 'same_slot'|'overdue', ... }]  ← M1-5 冲突检测
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const sp = request.nextUrl.searchParams;
  const today = todayShanghai();
  const raw = sp.get('start');

  let date: string;
  if (raw) {
    if (!isDateStr(raw)) {
      return NextResponse.json({ error: 'start 须为 YYYY-MM-DD' }, { status: 400 });
    }
    date = raw;
  } else {
    date = today;
  }

  try {
    const view = await buildWeekView(date, today);
    return NextResponse.json(view);
  } catch (err) {
    console.error('[content/week] 查询失败', err);
    return NextResponse.json({ error: '查询周排期失败' }, { status: 500 });
  }
}
