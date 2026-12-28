import jwt from 'jsonwebtoken';

/**
 * 会话签名（JWT）
 *
 * ⚠️ 安全说明（2026-12-28）：
 *   旧实现把密钥默认值 `your-secret-key-change-in-production` 写在源码里，
 *   仓库为 public → 任何人都能用这个公开密钥伪造合法的会话 token。
 *   而此前登录接口只下发未签名的 `userId` cookie，JWT 实际是死代码。
 *   本次改造后：
 *     1. JWT_SECRET 不再有默认值，未配置时模块加载即抛错（不静默降级）；
 *     2. 登录接口统一下发签名 `token` cookie，接口只认签名 token；
 *     3. 生产环境请使用 ≥ 32 位的随机长串（见 .env.production.example）。
 */

/** 会话有效期（秒）：7 天，与下发 cookie 的 maxAge 保持一致 */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

export interface SessionPayload {
  userId: string;
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error(
      '[auth] JWT_SECRET 未配置或过短（至少 16 位）。拒绝签发/校验会话 —— 请在环境变量中配置随机长串。'
    );
  }
  return secret;
}

// 启动即校验：模块首次加载时就要求密钥就绪，避免带着空密钥跑到第一个请求才失败。
getJwtSecret();

export function generateToken(payload: SessionPayload): string {
  // 环境变量里可能带引号（如 JWT_EXPIRES_IN="7d"），这里去掉首尾引号再交给 jwt.sign
  const rawExpiresIn = process.env.JWT_EXPIRES_IN?.trim().replace(/^["']|["']$/g, '');
  const expiresIn = rawExpiresIn || '7d';
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: expiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (typeof decoded === 'string' || !decoded || typeof decoded.userId !== 'string') {
      return null;
    }
    return { userId: decoded.userId };
  } catch {
    return null;
  }
}
