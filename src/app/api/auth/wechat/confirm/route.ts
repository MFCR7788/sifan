import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api-auth';
import { setSessionCookie } from '@/lib/session';
import { logger } from '@/utils/logger';

// 简单的内存存储（生产环境应该使用Redis）
const qrCodeSessions = new Map<string, { scanned: boolean; confirmed: boolean; userId?: string; token?: string }>();

export async function POST(request: NextRequest) {
	try {
		// 2026-12-28 安全整改：此前本接口无任何鉴权，body 里传任意 userId
		// 就能换来该用户的签名 token（等于任意账号接管）。
		// 现在必须已登录，确认人只能是当前会话用户本人。
		const guard = await requireUser(request);
		if (!guard.ok) return guard.response;
		const userId = guard.user.id;

		const body = await request.json();
		const { sceneStr } = body;

		if (!sceneStr) {
			return NextResponse.json(
				{ success: false, error: '缺少必要参数' },
				{ status: 400 }
			);
		}

		const session = qrCodeSessions.get(sceneStr);

		if (!session) {
			return NextResponse.json(
				{ success: false, error: '二维码已过期' },
				{ status: 400 }
			);
		}

		// 更新session
		session.scanned = true;
		session.confirmed = true;
		session.userId = userId;

		qrCodeSessions.set(sceneStr, session);

		// 下发签名 token cookie，不再在 JSON 中返回 token
		const response = NextResponse.json({
			success: true,
		});
		setSessionCookie(response, userId);
		return response;
	} catch (error: unknown) {
		logger.error('Failed to confirm QR code login:', error);
		return NextResponse.json(
			{ success: false, error: error instanceof Error ? error.message : '确认登录失败' },
			{ status: 500 }
		);
	}
}
