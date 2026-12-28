import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { scanAndSummarize } from '@/lib/geo/checklist';
import { toScanText } from '@/lib/geo/html';

/**
 * GEO 巡检 API
 *
 * 输入一段文本（内容稿 / 网页 HTML），返回 8 项 Checklist 得分与不合格项。
 *
 * 两个用途：
 *   1. M2 工坊编辑时的实时侧栏评分（M2-3）
 *   2. M6 监测中心对官网真实页面的批量体检
 *
 * ⚠️ 服务端主动拉取外部 URL 有 SSRF 风险，这里只允许本站域名。
 */
export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  let body: { text?: string; url?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: '请求体必须是 JSON' }, { status: 400 });
  }

  let text = body.text ?? '';

  // 抓取指定页面（仅限本站）
  if (!text && body.url) {
    const url = new URL(body.url, 'https://www.zjsifan.com');
    if (url.hostname !== 'www.zjsifan.com' && url.hostname !== 'zjsifan.com') {
      return NextResponse.json(
        { error: '只允许巡检本站页面' },
        { status: 400 }
      );
    }
    try {
      const res = await fetch(url.toString(), {
        headers: { 'user-agent': 'lunai-geo-audit' },
        cache: 'no-store',
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `目标页面返回 ${res.status}` },
          { status: 502 }
        );
      }
      text = await res.text();
    } catch {
      return NextResponse.json(
        { error: '抓取目标页面失败' },
        { status: 502 }
      );
    }
  }

  if (!text.trim()) {
    return NextResponse.json(
      { error: '需要提供 text 或 url' },
      { status: 400 }
    );
  }

  // HTML 页面先归一化为 Markdown 结构，判定规则本身不变
  const summary = scanAndSummarize(toScanText(text));

  return NextResponse.json({
    score: summary.score,
    grade: summary.grade,
    pass: summary.pass,
    warn: summary.warn,
    fail: summary.fail,
    results: summary.results,
    scannedAt: new Date().toISOString(),
  });
}
