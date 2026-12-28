import { NextRequest, NextResponse } from 'next/server';
import { userManager } from '@/storage/database/userManager';
import type { UpdateUser } from '@/storage/database/shared/schema';
import { requireUser } from '@/lib/api-auth';
import { logger } from '@/utils/logger';

/** 更新本人资料（身份只认签名 token） */
export async function PATCH(request: NextRequest) {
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
		const updateData = body as Partial<UpdateUser>;

		const user = await userManager.updateUser(userId, updateData);
		
		if (!user) {
			return NextResponse.json(
				{ error: '更新失败，用户不存在' },
				{ status: 404 }
			);
		}

		return NextResponse.json({
			message: '更新成功',
			user,
		});
	} catch (error: unknown) {
		logger.error('Update user error:', error);
		return NextResponse.json(
			{ error: error instanceof Error ? error.message : '更新失败，请稍后重试' },
			{ status: 500 }
		);
	}
}
