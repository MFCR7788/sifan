import { NextRequest, NextResponse } from 'next/server';
import { userManager } from '@/storage/database/userManager';
import { requireUser } from '@/lib/api-auth';
import { logger } from '@/utils/logger';

/** 修改本人密码（身份只认签名 token） */
export async function POST(request: NextRequest) {
	try {
		const guard = await requireUser(request);
		if (!guard.ok) {
			return NextResponse.json(
				{ error: '未登录' },
				{ status: 401 }
			);
		}
		const userId = guard.user.id;

		const body = await request.json();
		const { oldPassword, newPassword } = body;

		if (!oldPassword || !newPassword) {
			return NextResponse.json(
				{ error: '请提供旧密码和新密码' },
				{ status: 400 }
			);
		}

		if (newPassword.length < 6) {
			return NextResponse.json(
				{ error: '新密码至少6位' },
				{ status: 400 }
			);
		}

		const success = await userManager.changePassword(userId, oldPassword, newPassword);
		
		if (!success) {
			return NextResponse.json(
				{ error: '旧密码错误' },
				{ status: 400 }
			);
		}

		return NextResponse.json({
			message: '密码修改成功',
		});
	} catch (error: unknown) {
		logger.error('Change password error:', error);
		return NextResponse.json(
			{ error: '修改密码失败，请稍后重试' },
			{ status: 500 }
		);
	}
}
