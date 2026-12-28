import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/session';
import { logger } from '@/utils/logger';

export async function POST(_request: NextRequest) {
	try {
		const response = NextResponse.json({
			message: '登出成功',
		});

		// 清除签名会话 Cookie（同时清掉历史遗留的 userId cookie）
		clearSessionCookie(response);

		return response;
	} catch (error: unknown) {
		logger.error('Logout error:', error);
		return NextResponse.json(
			{ error: '登出失败' },
			{ status: 500 }
		);
	}
}
