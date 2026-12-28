import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { getEntry, getMaster, saveEntryGeo } from '@/lib/console/content-repo';
import { composeMasterText } from '@/lib/console/content-compose';
import { scanAndSummarize } from '@/lib/geo/checklist';
import { toScanText } from '@/lib/geo/html';

/**
 * M2-3 · 平台稿 GEO 巡检
 *
 *   POST /api/console/content/entries/:id/geo
 *
 * 平台稿的文本来自 entry.body（平台适配后的成品）；body 为空时退回用母版
 * 拼出的文本，这样刚铺出来还没写平台文案的稿也有一个「母版基线分」。
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  try {
    const entry = await getEntry(id);
    if (!entry) return NextResponse.json({ error: '内容条目不存在' }, { status: 404 });

    let text = (entry.body ?? '').trim();
    if (!text) {
      const master = await getMaster(entry.masterId);
      text = master ? composeMasterText(master) : '';
    }
    if (!text.trim()) {
      return NextResponse.json({ error: '条目与母版都没有正文，无法巡检' }, { status: 400 });
    }

    const summary = scanAndSummarize(toScanText(text));
    const scannedAt = new Date().toISOString();
    await saveEntryGeo(id, summary.score, { results: summary.results, scannedAt });

    return NextResponse.json({
      score: summary.score,
      grade: summary.grade,
      pass: summary.pass,
      warn: summary.warn,
      fail: summary.fail,
      results: summary.results,
      scannedAt,
      source: (entry.body ?? '').trim() ? 'entry' : 'master',
    });
  } catch (err) {
    console.error('[content/entries/:id/geo] 巡检失败', err);
    return NextResponse.json({ error: 'GEO 巡检失败' }, { status: 500 });
  }
}
