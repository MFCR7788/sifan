import { NextRequest, NextResponse } from 'next/server';
import { createWechatNativePay } from '@/services/wechatPay';
import { createAlipayQrPay } from '@/services/alipay';
import QRCode from 'qrcode';
import { createPaymentOrder, updatePaymentOrder } from '@/storage/database/paymentOrderManager';
import { memberManager } from '@/storage/database/memberManager';
import { requireUser } from '@/lib/api-auth';
import { paymentEnabled, PAYMENT_DISABLED_ERROR } from '@/lib/feature-flags';
import { logger } from '@/utils/logger';

const paymentLogger = logger.withContext('payment-create');

// 类型守卫：检查error是否为Error对象
function isError(error: unknown): error is Error {
  return error instanceof Error;
}

export async function POST(request: NextRequest) {
  // 2026-12-28 安全整改：支付功能冻结，入口直接 404，不查库、不调第三方
  if (!paymentEnabled) {
    return NextResponse.json(
      { success: false, error: PAYMENT_DISABLED_ERROR },
      { status: 404 }
    );
  }

  try {
    // 身份只认签名 token（2026-12-28 安全整改：删除 x-user-id / userId cookie 读取）
    const guard = await requireUser(request);
    if (!guard.ok) return guard.response;
    const userId = guard.user.id;

    const body = await request.json();
    const { paymentMethod, amount, description, type, metadata = {} } = body;

    // 验证参数
    if (!paymentMethod || !amount || !description || !type) {
      return NextResponse.json(
        { success: false, error: '参数不完整' },
        { status: 400 }
      );
    }

    // 验证支付方式
    if (!['wechat', 'alipay'].includes(paymentMethod)) {
      return NextResponse.json(
        { success: false, error: '不支持的支付方式' },
        { status: 400 }
      );
    }

    // 验证订单类型
    if (!['recharge', 'membership', 'points'].includes(type)) {
      return NextResponse.json(
        { success: false, error: '不支持的订单类型' },
        { status: 400 }
      );
    }

    // 金额验证
    if (amount <= 0) {
      return NextResponse.json(
        { success: false, error: '金额必须大于0' },
        { status: 400 }
      );
    }

    let qrCodeUrl = '';
    let transactionId = '';

    // 确保会员存在并获取会员ID
    const member = await memberManager.ensureMemberExists(userId);

    // 创建支付订单
    const order = await createPaymentOrder({
      userId,
      memberId: member.id,
      orderType: type,
      amount: Math.round(amount * 100), // 转换为分
      paymentMethod,
      description,
      metadata,
    });

    // 调用支付接口
    if (paymentMethod === 'wechat') {
      // 检查是否为开发环境，如果是，使用模拟支付
      const isDev = process.env.NODE_ENV === 'development';

      if (isDev && !process.env.WECHAT_PAY_ENABLE_REAL) {
        // 开发环境：使用模拟支付（官方二维码链接占位，仅本地联调用）
        paymentLogger.info('使用模拟支付（开发环境）', { orderNo: order.orderNo });
        qrCodeUrl = `https://pay.weixin.qq.com/mock?q=${order.orderNo}`;
        transactionId = `mock_${order.orderNo}`;
      } else {
        // 生产环境：调用真实的微信支付接口
        try {
          const result = await createWechatNativePay({
            description,
            out_trade_no: order.orderNo,
            amount: Math.round(amount * 100),
          });

          qrCodeUrl = result.code_url;
          transactionId = result.prepay_id;

          if (!qrCodeUrl) {
            throw new Error('微信支付接口未返回 code_url');
          }
        } catch (wechatError: unknown) {
          paymentLogger.error(
            '微信支付接口调用失败',
            isError(wechatError) ? wechatError : undefined,
            { orderNo: order.orderNo }
          );
          throw new Error(
            `微信支付失败: ${isError(wechatError) ? wechatError.message : '未知错误'}`
          );
        }
      }
    } else if (paymentMethod === 'alipay') {
      // 支付宝（单位：元）
      const result = await createAlipayQrPay({
        outTradeNo: order.orderNo,
        totalAmount: amount,
        subject: description,
      });
      qrCodeUrl = result.qr_code;
      transactionId = result.out_trade_no;
    }

    // 生成二维码图片（Base64）
    const qrCodeImage = await QRCode.toDataURL(qrCodeUrl, {
      width: 300,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    });

    // 回写订单的二维码链接与交易ID
    await updatePaymentOrder(order.orderNo, { transactionId, qrCodeUrl });

    return NextResponse.json({
      success: true,
      orderNo: order.orderNo,
      orderId: order.id,
      transactionId,
      qrCodeImage,
      amount: amount,
    });
  } catch (error: unknown) {
    paymentLogger.error(
      '创建支付订单失败',
      isError(error) ? error : undefined
    );

    // 判断错误类型，返回更详细的错误信息
    if (isError(error) && error.message?.includes('微信支付未初始化')) {
      return NextResponse.json(
        {
          success: false,
          error: '微信支付配置错误',
          details: '微信支付 SDK 未正确初始化，请联系管理员检查服务器配置',
        },
        { status: 500 }
      );
    }

    if (isError(error) && error.message?.includes('创建微信支付订单失败')) {
      return NextResponse.json(
        {
          success: false,
          error: '微信支付接口调用失败',
          details: error.message,
        },
        { status: 500 }
      );
    }

    if (isError(error) && error.message?.includes('code_url')) {
      return NextResponse.json(
        {
          success: false,
          error: '微信支付返回数据异常',
          details: error.message,
        },
        { status: 500 }
      );
    }

    // 数据库错误
    if (isError(error) && (error.message?.includes('Database') || error.message?.includes('PGDATABASE'))) {
      return NextResponse.json(
        {
          success: false,
          error: '数据库错误',
          details: '无法连接到数据库，请联系管理员',
        },
        { status: 500 }
      );
    }

    // 其他未知错误
    return NextResponse.json(
      {
        success: false,
        error: '创建支付订单失败',
        details: isError(error) ? error.message : '服务器内部错误',
      },
      { status: 500 }
    );
  }
}
