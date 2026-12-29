import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { runAiWorker } from '@/lib/console/ai-worker';

/**
 * AI 员工 · 定时运行入口（供服务器 crontab 调用）
 *
 *   GET  /api/cron/ai-worker                        → 跑一轮（默认 3 篇）
 *   POST /api/cron/ai-worker { limit?, dryRun? }     → 可控参数
 *
 * 鉴权：只接受 `Authorization: Bearer $AI_WORKER_CRON_TOKEN`。
 *   - 未配置令牌 → 403（fail closed，绝不回退到任何默认值）
 *   - 令牌不匹配 → 403（timing-safe 比较）
 *   - 不接受 query token（会进 nginx 访问日志，等于明文泄漏）
 *
 * 幂等：同日重复运行会覆盖日报（report_date 唯一），待审项按行插入，
 *      重复调用会产生重复待审项 —— 因此 crontab 每天只跑一次；
 *      手工重跑请用 dryRun=true 先看效果。
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}

async function handle(request: NextRequest) {
  const expected = process.env.AI_WORKER_CRON_TOKEN?.trim() || '';
  if (!expected) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const authHeader = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  const token = match?.[1]?.trim() || '';
  if (!token || !timingSafeEquals(token, expected)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) || {};
    const limit = body.limit ? Number(body.limit) : undefined;
    const dryRun = body.dryRun === true;

    const result = await runAiWorker({
      limit: Number.isFinite(limit) ? Number(limit) : undefined,
      dryRun,
    });

    return NextResponse.json(
      { ...result },
      { status: result.ok ? 200 : 500, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[cron/ai-worker] 运行失败', err);
    return NextResponse.json({ error: 'AI 员工运行失败' }, { status: 500 });
  }
}
