import { NextRequest, NextResponse } from 'next/server';
import { orderManager } from '@/storage/database/orderManager';
import { requireUser } from '@/lib/api-auth';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET(
	request: NextRequest,
	{ params }: { params: Promise<{ orderNumber: string }> }
) {
	try {
		// 2026-12-28 安全整改：订单含姓名/手机号/邮箱等 PII，须登录后才能查询
		const guard = await requireUser(request);
		if (!guard.ok) return guard.response;

		const { orderNumber } = await params;

		// 获取订单信息
		const order = await orderManager.getOrderByOrderNumber(orderNumber);

		if (!order) {
			return NextResponse.json(
				{
					success: false,
					error: '订单不存在',
				},
				{ status: 404 }
			);
		}

		return NextResponse.json({
			success: true,
			data: order,
		});
	} catch (error: unknown) {
		console.error('Get order error:', error);

		return NextResponse.json(
			{
				success: false,
				error: error instanceof Error ? error.message : '获取订单失败',
			},
			{ status: 500 }
		);
	}
}

export async function PATCH(
	request: NextRequest,
	{ params }: { params: Promise<{ orderNumber: string }> }
) {
	try {
		// 2026-12-28 安全整改：改支付状态属写操作，必须是管理员
		const guard = await requireAdmin(request);
		if (!guard.ok) return guard.response;

		const { orderNumber } = await params;
		const body = await request.json();

		// 更新订单支付状态
		if (body.status && ['paid', 'cancelled'].includes(body.status)) {
			const order = await orderManager.updateOrderPaymentStatus(
				orderNumber,
				body.status,
				body.paymentMethod
			);

			if (!order) {
				return NextResponse.json(
					{
						success: false,
						error: '订单不存在',
					},
					{ status: 404 }
				);
			}

			return NextResponse.json({
				success: true,
				data: order,
			});
		}

		return NextResponse.json(
			{
				success: false,
				error: '无效的请求参数',
			},
			{ status: 400 }
		);
	} catch (error: unknown) {
		console.error('Update order error:', error);

		return NextResponse.json(
			{
				success: false,
				error: error instanceof Error ? error.message : '更新订单失败',
			},
			{ status: 500 }
		);
	}
}
