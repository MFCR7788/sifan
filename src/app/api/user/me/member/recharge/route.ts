import { NextRequest, NextResponse } from 'next/server';
import { memberManager } from '@/storage/database/memberManager';
import { requireUser } from '@/lib/api-auth';
import { paymentEnabled, PAYMENT_DISABLED_ERROR } from '@/lib/feature-flags';
import { logger } from '@/utils/logger';

const rechargeLogger = logger.withContext('member-recharge');

export async function POST(request: NextRequest) {
	// 2026-12-28 安全整改：本接口无需支付凭证即可直接加余额（等价于无限充值漏洞），
	// 支付冻结期间入口直接 404，不查库、不改余额。
	if (!paymentEnabled) {
		return NextResponse.json(
			{ error: PAYMENT_DISABLED_ERROR },
			{ status: 404 }
		);
	}

	try {
		// 身份只认签名 token（2026-12-28 安全整改：删除 userId cookie 读取）
		const guard = await requireUser(request);
		if (!guard.ok) return guard.response;
		const userId = guard.user.id;

		const body = await request.json();
		const { amount, paymentMethod, description } = body;

		// 验证参数
		if (!amount || amount <= 0) {
			return NextResponse.json(
				{ error: '充值金额必须大于0' },
				{ status: 400 }
			);
		}

		if (!paymentMethod) {
			return NextResponse.json(
				{ error: '请选择支付方式' },
				{ status: 400 }
			);
		}

		// 获取会员信息
		const member = await memberManager.getMemberByUserId(userId);

		if (!member) {
			return NextResponse.json(
				{ error: '会员不存在' },
				{ status: 404 }
			);
		}

		// 执行充值
		const { member: updatedMember } = await memberManager.rechargeBalance(
			userId,
			amount,
			paymentMethod,
			'', // paymentTransactionId - 实际场景中应由支付平台返回
			description || `充值 ¥${amount / 100}`,
		);

		rechargeLogger.info('余额充值成功（直接加余额接口，仅支付回调链路可用）', {
			userId,
			amount,
		});

		return NextResponse.json({
			message: '充值成功',
			member: updatedMember,
			transaction: {
				amount,
				balanceBefore: member.balance,
				balanceAfter: updatedMember.balance,
			},
		});
	} catch (error: unknown) {
		rechargeLogger.error(
			'充值失败',
			error instanceof Error ? error : undefined
		);

		// 如果是数据库连接错误，返回 401
		if (error instanceof Error && (error.message?.includes('Database') || error.message?.includes('PGDATABASE'))) {
			return NextResponse.json(
				{ error: '数据库未配置' },
				{ status: 401 }
			);
		}

		return NextResponse.json(
			{ error: error instanceof Error ? error.message : '充值失败，请稍后重试' },
			{ status: 500 }
		);
	}
}
