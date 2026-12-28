import { NextRequest, NextResponse } from 'next/server';
import { sendSms } from '@/services/smsService';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { logger } from '@/utils/logger';

// 同一 IP 10 分钟内最多 5 次发送请求（含失败），超出返回 429
const SMS_IP_LIMIT = 5;
const SMS_IP_WINDOW_MS = 10 * 60 * 1000;

export async function POST(request: NextRequest) {
  // 2026-12-28 安全整改：按 IP 限流，防止短信轰炸 / 刷接口
  const ip = getClientIp(request);
  const limitResult = rateLimit(`sms-send:${ip}`, SMS_IP_LIMIT, SMS_IP_WINDOW_MS);
  if (!limitResult.allowed) {
    return NextResponse.json(
      { error: '请求过于频繁，请稍后再试' },
      {
        status: 429,
        headers: { 'Retry-After': String(limitResult.retryAfterSeconds) },
      }
    );
  }

  try {
    const body = await request.json();
    const { phone } = body;

    if (!phone) {
      return NextResponse.json({ error: '手机号不能为空' }, { status: 400 });
    }

    const phoneRegex = /^1[3-9]\d{9}$/;
    if (!phoneRegex.test(phone)) {
      return NextResponse.json({ error: '请输入有效的手机号' }, { status: 400 });
    }

    const result = await sendSms(phone);

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: '验证码发送成功，5分钟内有效'
      });
    } else {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }
  } catch (error: unknown) {
    logger.error('Send SMS API error:', error);
    return NextResponse.json({ error: '发送验证码失败，请稍后重试' }, { status: 500 });
  }
}