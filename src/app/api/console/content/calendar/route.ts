import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { eventsBetween, ALL_EVENTS } from '@/lib/console/calendar-events';
import { addDays, isDateStr, todayShanghai } from '@/lib/console/content-dates';

/**
 * M1-7 节假日与活动日历
 *
 *   GET /api/console/content/calendar?from=&to=
 *       默认：今天起 30 天。返回 { events: [{date,name,type,tip}], total }
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const sp = request.nextUrl.searchParams;
  const today = todayShanghai();
  const from = isDateStr(sp.get('from')) ? sp.get('from')! : today;
  const to = isDateStr(sp.get('to')) ? sp.get('to')! : addDays(from, 30);
  if (to < from) {
    return NextResponse.json({ error: 'to 不能早于 from' }, { status: 400 });
  }
  const events = eventsBetween(from, to);
  return NextResponse.json(
    { from, to, events, total: events.length, allCount: ALL_EVENTS.length },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
