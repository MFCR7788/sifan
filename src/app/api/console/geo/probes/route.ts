import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { addManualProbe, listProbes } from '@/lib/console/geo-repo';
import { isDateStr } from '@/lib/console/content-dates';

/**
 * M6 GEO 监测 · 探测记录
 *
 *   GET  /api/console/geo/probes?runDate=YYYY-MM-DD&limit=100 → { probes, count }
 *   POST /api/console/geo/probes { keyword, platform, answer, model?, runDate? } → 201 { probe, judgement }
 *        （手工录入：把某平台对某问法的真实回答贴进来，自动判定是否引用 / 同名干扰 / 竞品）
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const sp = request.nextUrl.searchParams;
    const runDate = sp.get('runDate') ?? undefined;
    if (runDate && !isDateStr(runDate)) {
      return NextResponse.json({ error: 'runDate 格式应为 YYYY-MM-DD' }, { status: 400 });
    }
    const limit = Number(sp.get('limit') ?? 100) || 100;
    const probes = await listProbes({ runDate, limit });
    return NextResponse.json(
      { probes, count: probes.length },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[geo/probes] 查询失败', err);
    return NextResponse.json({ error: '查询探测记录失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const body = await request.json();
    const res = await addManualProbe({
      keyword: body?.keyword,
      platform: body?.platform,
      answer: body?.answer,
      model: body?.model,
      runDate: body?.runDate,
    });
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json({ probe: res.probe, judgement: res.judgement }, { status: 201 });
  } catch (err) {
    console.error('[geo/probes] 录入失败', err);
    return NextResponse.json({ error: '录入探测记录失败' }, { status: 500 });
  }
}
