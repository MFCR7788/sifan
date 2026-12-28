import { NextRequest, NextResponse } from 'next/server';
import { getDb } from 'coze-coding-dev-sdk';
import { users } from '@/storage/database/shared/schema';
import { eq } from 'drizzle-orm';
import { requireAdmin } from '@/lib/admin-auth';
import { USER_ROLES, type UserRole } from '@/lib/roles';
import { invalidateAuthCache } from '@/lib/auth-cache';

type UserUpdateData = {
	name?: string;
	email?: string | null;
	isAdmin?: boolean;
	role?: UserRole;
	isActive?: boolean;
	updatedAt: string;
};

export async function PATCH(
	request: NextRequest,
	{ params }: { params: Promise<{ id: string }> }
) {
	try {
		const guard = await requireAdmin(request);
		if (!guard.ok) return guard.response;
		const { id } = await params;

		const body = await request.json();

		// 角色校验（2026-12-28 引入）：只接受合法枚举
		if (body.role !== undefined && !USER_ROLES.includes(body.role)) {
			return NextResponse.json(
				{ success: false, error: `无效的角色：${body.role}` },
				{ status: 400 }
			);
		}

		// 防止把自己降级（管理员自锁）
		if (id === guard.admin.id) {
			if (body.isAdmin === false) {
				return NextResponse.json(
					{ success: false, error: '不能修改自己的管理员权限' },
					{ status: 400 }
				);
			}
			if (body.role !== undefined && body.role !== 'admin') {
				return NextResponse.json(
					{ success: false, error: '不能修改自己的角色' },
					{ status: 400 }
				);
			}
		}

		const updateData: UserUpdateData = { updatedAt: new Date().toISOString() };

		if (body.name !== undefined) updateData.name = body.name;
		// 空字符串转换为null
		if (body.email !== undefined) updateData.email = body.email.trim() || null;
		if (body.isAdmin !== undefined) updateData.isAdmin = body.isAdmin;
		if (body.isActive !== undefined) updateData.isActive = body.isActive;

		// role 与 isAdmin 保持同步：role === 'admin' 时 isAdmin 必为 true
		if (body.role !== undefined) {
			updateData.role = body.role;
			updateData.isAdmin = body.role === 'admin';
		} else if (body.isAdmin !== undefined) {
			updateData.role = body.isAdmin ? 'admin' : 'member';
		}

		const db = await getDb();

		const result = await db
			.update(users)
			.set(updateData)
			.where(eq(users.id, id));

		// 角色 / 管理员标记 / 停用状态可能已变：立刻失效该用户的鉴权短缓存
		invalidateAuthCache(id);

		return NextResponse.json({ success: true });
	} catch (error: unknown) {
		console.error('Failed to update user:', error);
		const errorMessage = error instanceof Error ? error.message : '更新用户失败';
		return NextResponse.json(
			{ success: false, error: errorMessage },
			{ status: 500 }
		);
	}
}
