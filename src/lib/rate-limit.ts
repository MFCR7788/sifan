import type { NextRequest } from 'next/server';

/**
 * 进程内滑动窗口限流（2026-12-28 安全整改 · 第一批）
 *
 * 说明：单节点 pm2 部署下的轻量限流，不依赖 Redis / 第三方服务。
 * 已知限制：pm2 重启计数清零；将来多实例部署时需改为 Redis 或数据库计数。
 */

const buckets = new Map<string, number[]>();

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
  const timestamps = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);

  if (timestamps.length >= limit) {
    buckets.set(key, timestamps);
    const oldest = timestamps[0] ?? now;
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
    };
  }

  timestamps.push(now);
  buckets.set(key, timestamps);

  // 简单清理：桶过多时回收已全部过期的键，避免内存无限增长
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (!v.some((t) => now - t < windowMs)) {
        buckets.delete(k);
      }
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
