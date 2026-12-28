import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { markNotificationsRead } from '@/lib/console/notifications-repo';

/**
 * M9 通知中心 · 标为已读
 *
 *   POST /api/console/notifications/read  { all: true } 或 { ids: [...] }
 */
export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: '请求体必须是 JSON' }, { status: 400 });
  }
  const body = (raw && typeof raw === 'object' ? raw : {}) as { all?: unknown; ids?: unknown };

  const all = body.all === true;
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === 'string') : [];
  if (!all && ids.length === 0) {
    return NextResponse.json({ error: '需要传 { all: true } 或 { ids: [...] }' }, { status: 400 });
  }

  try {
    const updated = await markNotificationsRead({ all, ids });
    return NextResponse.json({ updated });
  } catch (err) {
    console.error('[notifications/read] 标记失败', err);
    return NextResponse.json({ error: '标记已读失败' }, { status: 500 });
  }
}
