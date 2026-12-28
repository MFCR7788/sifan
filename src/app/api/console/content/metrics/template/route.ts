import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { buildMetricsTemplateCsv } from '@/lib/console/metrics';

/**
 * M11 数据导入 · 导入模板下载（带 BOM，Excel 直接打开不乱码）
 *
 *   GET /api/console/content/metrics/template
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const csv = `\uFEFF${buildMetricsTemplateCsv()}`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="metrics-template.csv"',
      'Cache-Control': 'no-store',
    },
  });
}
