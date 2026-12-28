import { NextRequest, NextResponse } from 'next/server';
import { userManager } from '@/storage/database/userManager';
import { verifySmsCode } from '@/services/smsService';
import { setSessionCookie } from '@/lib/session';
import { logger } from '@/utils/logger';

/**
 * 管理员手机号来自环境变量（与 login/route.ts 保持一致）。
 * 未配置时不启用「管理员免注册」分支 —— 不再把手机号写死在公开仓库里。
 */
const ADMIN_PHONE = process.env.ADMIN_PHONE?.trim() || '';
// 品牌升级：魔法超人 → 路耐，管理员邮箱同步。
// 说明：登录实际以 ADMIN_PHONE 为准（短信验证码），邮箱仅用于登录后展示，
//       历史值 admin@magic-superman.com 不再作为有效账号，不影响任何已登录会话。
const ADMIN_EMAIL = 'admin@zjsifan.com';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { phone, code } = body;

    if (!phone || !code) {
      return NextResponse.json({ error: '手机号和验证码不能为空' }, { status: 400 });
    }

    const verifyResult = verifySmsCode(phone, code);
    if (!verifyResult.success) {
      return NextResponse.json({ error: verifyResult.message }, { status: 400 });
    }

    let user;

    if (ADMIN_PHONE && phone === ADMIN_PHONE) {
      // 优先返回数据库里的真实管理员记录。
      //
      // 原因：此前这里直接返回硬编码的 id: 'admin-id'，而
      // /api/user/me 查库时找不到 'admin-id'（数据库里的真实主键是 uuid），
      // 应急通道又依赖未配置的 ADMIN_PHONE/ADMIN_EMAIL 环境变量 →
      // 管理员用验证码登录后 /api/user/me 返回 401，登录态直接断裂、后台打不开。
      const dbAdmin = await userManager.getUserByPhone(phone);
      if (dbAdmin) {
        const { password: _pw, ...adminWithoutPassword } = dbAdmin;
        user = adminWithoutPassword;
      } else {
        // 数据库里没有该管理员记录时的回落（应急身份）
        user = {
          id: 'admin-id',
          phone: ADMIN_PHONE,
          email: ADMIN_EMAIL,
          name: 'Admin',
          isAdmin: true,
          role: 'admin',
          isActive: true,
          createdAt: new Date().toISOString(),
        };
      }
    } else {
      const dbUser = await userManager.getUserByPhone(phone);
      if (!dbUser) {
        return NextResponse.json({ error: '该手机号未注册' }, { status: 401 });
      }
      
      const { password, ...userWithoutPassword } = dbUser;
      user = userWithoutPassword;
    }

    const response = NextResponse.json({ message: '登录成功', user });

    // 下发签名会话 Cookie（不再下发未签名的 userId cookie）
    setSessionCookie(response, user.id);

    return response;
  } catch (error: unknown) {
    logger.error('Login with code error:', error);
    return NextResponse.json({ error: '登录失败，请稍后重试' }, { status: 500 });
  }
}