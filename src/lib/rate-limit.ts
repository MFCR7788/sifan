import type { NextRequest } from 'next/server';

/**
 * 进程内滑动窗口限流（2026-12-28 安全整改 · 第一批）
 *
 * 说明：单节点 pm2 部署下的轻量限流，不依赖 Redis / 第三方服务。
 * 已知限制：pm2 重启计数清零；将来多实例部署时需改为 Redis 或数据库计数。
 *
 * 2026-12-29（性能第二批）：过期键改为「按调用次数定期回收」——
 *   此前只在 buckets.size > 5000 时才清理，量不大时过期键会一直占着内存。
 *   现在每 200 次调用扫一遍，按各桶自己的窗口长度判断是否已全部过期。
 */

interface Bucket {
  ts: number[];
  /** 该键的窗口长度（同一 key 通常固定；清理时按桶自身窗口判断） */
  win: number;
}

const buckets = new Map<string, Bucket>();

/** 每多少次 rateLimit 调用做一次过期键回收 */
const CLEAN_EVERY = 200;
let sinceClean = 0;

/** 取客户端 IP（nginx 反代链路上的第一个地址优先） */
export function getClientIp(request: NextRequest): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}

export interface RateLimitResult {
  allowed: boolean;
  /** 被限流时建议等待的秒数（用于 Retry-After） */
  retryAfterSeconds: number;
}

function sweep(now: number) {
  for (const [k, b] of buckets) {
    if (!b.ts.some((t) => now - t < b.win)) buckets.delete(k);
  }
}

/**
 * 滑动窗口限流：在 windowMs 内同一 key 最多允许 limit 次
 *
 * @param key      限流键（如 `sms-send:1.2.3.4`）
 * @param limit    窗口内最大请求数
 * @param windowMs 窗口长度（毫秒）
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const prev = buckets.get(key);
  const timestamps = (prev?.ts ?? []).filter((t) => now - t < windowMs);

  if (timestamps.length >= limit) {
    buckets.set(key, { ts: timestamps, win: windowMs });
    const oldest = timestamps[0] ?? now;
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
    };
  }

  timestamps.push(now);
  buckets.set(key, { ts: timestamps, win: windowMs });

  // 按调用次数定期回收过期键；桶数量异常增长时也立即回收
  sinceClean++;
  if (sinceClean >= CLEAN_EVERY || buckets.size > 5000) {
    sinceClean = 0;
    sweep(now);
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
