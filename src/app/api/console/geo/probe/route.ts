import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { probeQuestion } from '@/lib/console/geo-repo';

export const maxDuration = 60;

/**
 * M6 GEO 监测 · 实时探针（不落库）
 *
 *   POST /api/console/geo/probe { question } → { answer, judgement, latencyMs, model }
 *   未配置探测模型密钥时返回 503。
 */
export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const body = await request.json().catch(() => ({}));
    const question = String(body?.question ?? '').trim();
    if (!question) return NextResponse.json({ error: '问题不能为空' }, { status: 400 });
    const res = await probeQuestion(question);
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json(res);
  } catch (err) {
    console.error('[geo/probe] 实时探针失败', err);
    return NextResponse.json({ error: '实时探针失败' }, { status: 500 });
  }
}
