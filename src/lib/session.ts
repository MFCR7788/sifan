import type { NextRequest, NextResponse } from 'next/server';
import { generateToken, verifyToken, SESSION_MAX_AGE } from './auth';

/**
 * 会话 Cookie 读写（唯一入口）
 *
 * 会话只保存一个签名 token（JWT）。**不再下发未签名的 `userId` cookie** ——
 * 那是可被任意伪造的身份标识。旧 cookie 在下发/清除时顺手清掉，避免残留。
 */

export const SESSION_COOKIE = 'token';
/** 历史遗留的未签名身份 cookie（仅用于清理，不再读取） */
export const LEGACY_USER_COOKIE = 'userId';

export type CookieOptions = {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax';
  path: string;
  maxAge: number;
  domain?: string;
};

/**
 * Cookie 属性（沿用原有 COOKIE_SECURE / COOKIE_DOMAIN 逻辑）
 * 注意：Next 的 cookies.set 不接受显式 `domain: undefined` 之外的 undefined 字段，
 * 这里在未设置 domain 时返回不带 domain 的对象。
 */
export function sessionCookieOptions(maxAge: number = SESSION_MAX_AGE): CookieOptions {
  const isProduction = process.env.NODE_ENV === 'production';
  const domain = process.env.COOKIE_DOMAIN || (isProduction ? '.zjsifan.com' : undefined);
  const base: CookieOptions = {
    // 开发环境放宽以便调试；生产必须 httpOnly
    httpOnly: isProduction,
    secure: isProduction && process.env.COOKIE_SECURE !== 'false',
    sameSite: 'lax',
    path: '/',
    maxAge,
  };
  if (domain) base.domain = domain;
  return base;
}

/** 下发签名会话 cookie（同时清理历史遗留的 userId cookie） */
export function setSessionCookie(response: NextResponse, userId: string): NextResponse {
  const token = generateToken({ userId });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  response.cookies.set(LEGACY_USER_COOKIE, '', sessionCookieOptions(0));
  return response;
}

/** 清除会话 cookie（登出） */
export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0));
  response.cookies.set(LEGACY_USER_COOKIE, '', sessionCookieOptions(0));
  return response;
}

/**
 * 从请求中取签名 token：
 *   1) Authorization: Bearer <token>（服务端/移动端调用）
 *   2) token cookie（同源浏览器自动携带）
 */
export function readSessionToken(request: NextRequest): string | null {
  const authorization = request.headers.get('authorization');
  if (authorization) {
    const matched = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    if (matched) {
      const bearer = matched[1].trim();
      if (bearer) return bearer;
    }
  }
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  return cookie ? cookie : null;
}

/**
 * 解析当前登录用户 id（仅校验签名与有效期，不查库）
 * 校验失败返回 null —— 调用方必须视为「未登录」。
 */
export function resolveSessionUserId(request: NextRequest): string | null {
  const token = readSessionToken(request);
  if (!token) return null;
  const payload = verifyToken(token);
  return payload?.userId || null;
}
