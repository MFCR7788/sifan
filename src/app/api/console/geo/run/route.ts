import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { runAutoProbes } from '@/lib/console/geo-repo';

export const maxDuration = 120;

/**
 * M6 GEO 监测 · 自动探测
 *
 *   POST /api/console/geo/run { platforms?: string[], keywordIds?: string[], maxKeywords?: number }
 *        → { runId, runDate, total, succeeded, failed, cited, errors }
 *   探测模型：MiniMax 主 + DeepSeek 备（平台 deepseek 时 DeepSeek 优先），均未配置时返回 503
 *   （不编造回答），改用 POST /probes 手工录入。
 */
export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const body = await request.json().catch(() => ({}));
    const res = await runAutoProbes({
      platforms: Array.isArray(body?.platforms) ? body.platforms.map(String) : undefined,
      keywordIds: Array.isArray(body?.keywordIds) ? body.keywordIds.map(String) : undefined,
      maxKeywords: body?.maxKeywords ? Number(body.maxKeywords) : undefined,
    });
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    return NextResponse.json(res);
  } catch (err) {
    console.error('[geo/run] 自动探测失败', err);
    return NextResponse.json({ error: '自动探测失败' }, { status: 500 });
  }
}
