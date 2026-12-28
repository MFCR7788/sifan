import { NextRequest, NextResponse } from 'next/server';
import { memberManager } from '@/storage/database/memberManager';
import { userManager } from '@/storage/database/userManager';
import { requireUser } from '@/lib/api-auth';
import { logger } from '@/utils/logger';

/**
 * 获取当前登录用户的会员信息
 *
 * 身份只认签名 token（requireUser）—— 此前直接读未签名的 userId cookie /
 * x-user-id 请求头，可被任意伪造。
 */
export async function GET(request: NextRequest) {
	try {
		const guard = await requireUser(request);
		if (!guard.ok) {
			return NextResponse.json({ error: '未登录' }, { status: 401 });
		}
		const userId = guard.user.id;

		let member = await memberManager.getMemberByUserId(userId);

		// 如果会员不存在，自动创建基础会员
		if (!member) {
			try {
				// 获取用户信息，使用用户注册时间作为成为会员的时间
				const user = await userManager.getUserById(userId);
				const createdAt = user?.createdAt || new Date().toISOString();
				void createdAt;

				member = await memberManager.createMember({
					userId,
					memberLevel: 'basic',
					balance: 0,
					points: 0,
					totalRecharge: 0,
					totalConsumption: 0,
					memberStatus: 'active',
				});
			} catch (createError) {
				logger.error('Auto-create member error:', createError);
				return NextResponse.json(
					{ error: '会员信息创建失败' },
					{ status: 500 }
				);
			}
		}

		return NextResponse.json({ member });
	} catch (error: unknown) {
		logger.error('Get member error:', error);

		// 如果是数据库连接错误，返回 401 而不是 500
		if (error instanceof Error && (error.message?.includes('Database') || error.message?.includes('PGDATABASE'))) {
			return NextResponse.json(
				{ error: '数据库未配置' },
				{ status: 401 }
			);
		}

		return NextResponse.json(
			{ error: '获取会员信息失败' },
			{ status: 500 }
		);
	}
}
