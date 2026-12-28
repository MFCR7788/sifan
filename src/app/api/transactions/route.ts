import { NextRequest, NextResponse } from 'next/server';
import { memberManager } from '@/storage/database/memberManager';
import { requireUser } from '@/lib/api-auth';

/**
 * 获取用户交易记录
 *
 * ⚠️ 安全说明（2026-12-28）：身份只认签名 token。此前直接读未签名的
 *   userId cookie，`curl -H 'Cookie: userId=<任意id>'` 即可读他人交易。
 */
export async function GET(request: NextRequest) {
  try {
    const guard = await requireUser(request);
    if (!guard.ok) {
      return NextResponse.json(
        { success: false, error: '用户未登录' },
        { status: 401 }
      );
    }
    const userId = guard.user.id;

    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20');
    const offset = parseInt(searchParams.get('offset') || '0');

    const transactions = await memberManager.getUserTransactions(
      userId,
      limit,
      offset
    );

    return NextResponse.json({
      success: true,
      transactions,
      total: transactions.length,
    });
  } catch (error: unknown) {
    console.error('Get transactions error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '获取交易记录失败' },
      { status: 500 }
    );
  }
}
