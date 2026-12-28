import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { importMetricsText } from '@/lib/console/metrics-repo';

/**
 * M11 数据导入 · 导入每日平台指标（CSV / TSV 文本）
 *
 *   POST /api/console/content/metrics/import  { text, filename? }
 *        → { batchId, totalRows, inserted, updated, failed, errors[] }
 *
 * 同一天×同一平台重复导入 = 覆盖（UPSERT）。行级校验：错行丢弃并逐行返回原因。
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
  const body = (raw && typeof raw === 'object' ? raw : {}) as { text?: unknown; filename?: unknown };

  const text = typeof body.text === 'string' ? body.text : '';
  if (!text.trim()) {
    return NextResponse.json({ error: '导入内容为空：请粘贴表格或上传 CSV 文件' }, { status: 400 });
  }
  if (text.length > 2_000_000) {
    return NextResponse.json({ error: '导入文本过大（上限约 2MB），请分批导入' }, { status: 400 });
  }
  const filename = typeof body.filename === 'string' && body.filename.trim() ? body.filename.trim() : null;

  try {
    const result = await importMetricsText(text, filename, guard.user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error('[content/metrics/import] 导入失败', err);
    return NextResponse.json({ error: '导入指标失败' }, { status: 500 });
  }
}
