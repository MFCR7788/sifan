import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { getMaster, saveMasterGeo } from '@/lib/console/content-repo';
import { composeMasterText } from '@/lib/console/content-compose';
import { scanAndSummarize } from '@/lib/geo/checklist';

/**
 * M2-3 · 母版 GEO 巡检（8 项 Checklist）
 *
 *   POST /api/console/content/masters/:id/geo
 *
 * 把母版的结构化字段拼成 Markdown 后跑 checklist.ts，结果落库
 * （content_masters.geo_score / geo_detail / geo_checked_at），
 * 返回 { score, grade, pass, warn, fail, results }。
 *
 * ⚠️ 巡检结果落库是为了列表页能直接显示最近分数；每次调用都覆盖。
 *    母版字段改过但没重新巡检时，列表上的分数是旧的（前端应提示）。
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  try {
    const master = await getMaster(id);
    if (!master) return NextResponse.json({ error: '母版不存在' }, { status: 404 });

    const text = composeMasterText(master);
    if (!text.trim()) {
      return NextResponse.json(
        { error: '母版内容为空，先填写钩子 / 数据 / 正文再巡检' },
        { status: 400 }
      );
    }

    const summary = scanAndSummarize(text);
    const scannedAt = new Date().toISOString();
    const detail = { results: summary.results, scannedAt };

    // 巡检结果三列单独落库（母版正文不在 MasterInput 白名单里，故不走 updateMaster）
    await saveMasterGeo(id, summary.score, detail);

    return NextResponse.json({
      score: summary.score,
      grade: summary.grade,
      pass: summary.pass,
      warn: summary.warn,
      fail: summary.fail,
      results: summary.results,
      scannedAt,
      scannedChars: text.length,
    });
  } catch (err) {
    console.error('[content/masters/:id/geo] 巡检失败', err);
    return NextResponse.json({ error: 'GEO 巡检失败' }, { status: 500 });
  }
}
