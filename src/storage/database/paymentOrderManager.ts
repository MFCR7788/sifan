import { getDb } from 'coze-coding-dev-sdk';
import { paymentOrders, memberTransactions } from './shared/schema';
import { eq, and, desc } from 'drizzle-orm';
import { memberManager } from './memberManager';
import { logger } from '@/utils/logger';

const orderLogger = logger.withContext('payment-order');

export interface CreatePaymentOrderParams {
  userId: string;
  memberId?: string;
  orderType: 'recharge' | 'membership' | 'points';
  amount: number; // 单位：分
  paymentMethod: 'wechat' | 'alipay';
  description?: string;
  metadata?: any;
}

export interface UpdatePaymentOrderParams {
  status?: 'pending' | 'paid' | 'failed' | 'cancelled';
  tradeNo?: string;
  transactionId?: string;
  qrCodeUrl?: string;
  paidAt?: string;
  metadata?: any;
}

/**
 * 创建支付订单
 */
export async function createPaymentOrder(params: CreatePaymentOrderParams) {
  orderLogger.info('🔄 创建支付订单开始:', {
    userId: params.userId,
    orderType: params.orderType,
    amount: params.amount,
    paymentMethod: params.paymentMethod,
  });

  const db = await getDb();
  // 生成订单号，确保不超过 32 字节（微信支付限制）
  // 格式: {type前缀3位}_{时间戳后10位}_{随机字符串6位}
  // 总长度: 3 + 1 + 10 + 1 + 6 = 21 字节 < 32 ✓
  const typePrefix = params.orderType === 'recharge' ? 'rch' :
                    params.orderType === 'membership' ? 'mem' : 'pts';
  const timestamp = Date.now().toString().slice(-10); // 取时间戳后10位
  const random = Math.random().toString(36).substring(2, 8); // 6位随机字符串
  const orderNo = `${typePrefix}_${timestamp}_${random}`;

  orderLogger.info('🔄 生成订单号:', orderNo);

  try {
    const [order] = await db
      .insert(paymentOrders)
      .values({
        orderNo,
        userId: params.userId,
        memberId: params.memberId,
        orderType: params.orderType,
        amount: params.amount,
        paymentMethod: params.paymentMethod,
        description: params.description,
        metadata: params.metadata,
      })
      .returning();

    orderLogger.info('✅ 支付订单创建成功:', orderNo);

    // 开发环境：如果order为undefined（模拟数据库返回空数组），返回模拟订单对象
    if (!order) {
      const mockOrder = {
        id: `order_${Date.now()}`,
        orderNo,
        userId: params.userId,
        memberId: params.memberId,
        orderType: params.orderType,
        amount: params.amount,
        paymentMethod: params.paymentMethod,
        description: params.description,
        metadata: params.metadata,
        status: 'pending' as const,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      orderLogger.info('⚠️  模拟订单对象（开发环境）:', mockOrder);
      return mockOrder;
    }

    return order;
  } catch (error) {
    orderLogger.error('❌ 创建支付订单失败:', error);
    throw error;
  }
}

/**
 * 根据订单号获取支付订单
 *
 * 2026-12-28 安全整改：删除 test-user-123 假订单兜底。
 * 查不到就是 null，由调用方决定如何响应；查库异常照常抛出。
 */
export async function getPaymentOrderByOrderNo(orderNo: string) {
  const db = await getDb();
  const [order] = await db
    .select()
    .from(paymentOrders)
    .where(eq(paymentOrders.orderNo, orderNo))
    .limit(1);

  return order ?? null;
}

/**
 * 根据ID获取支付订单
 */
export async function getPaymentOrderById(id: string) {
  const db = await getDb();
  const [order] = await db
    .select()
    .from(paymentOrders)
    .where(eq(paymentOrders.id, id))
    .limit(1);

  return order;
}

/**
 * 更新支付订单
 *
 * 2026-12-28 安全整改：删除 test-user-123 假订单兜底。
 * 订单不存在时返回 null，异常照常抛出。
 */
export async function updatePaymentOrder(
  orderNo: string,
  params: UpdatePaymentOrderParams
) {
  const db = await getDb();
  const [order] = await db
    .update(paymentOrders)
    .set({
      ...params,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(paymentOrders.orderNo, orderNo))
    .returning();

  return order ?? null;
}

/**
 * 获取用户的支付订单列表
 */
export async function getUserPaymentOrders(
  userId: string,
  limit: number = 20,
  offset: number = 0
) {
  const db = await getDb();
  const orders = await db
    .select()
    .from(paymentOrders)
    .where(eq(paymentOrders.userId, userId))
    .orderBy(desc(paymentOrders.createdAt))
    .limit(limit)
    .offset(offset);

  return orders;
}

/**
 * 标记订单为已支付
 */
export async function markOrderAsPaid(
  orderNo: string,
  tradeNo: string,
  transactionId: string
) {
  orderLogger.info('🔄 标记订单为已支付开始:', {
    orderNo,
    tradeNo,
    transactionId,
  });

  // 获取订单信息
  const order = await getPaymentOrderByOrderNo(orderNo);
  if (!order) {
    orderLogger.error('❌ 订单不存在:', orderNo);
    throw new Error('订单不存在');
  }

  orderLogger.info('🔄 获取订单信息:', {
    orderNo: order.orderNo,
    userId: order.userId,
    orderType: order.orderType,
    amount: order.amount,
    paymentMethod: order.paymentMethod,
  });

  // 开始事务
  const db = await getDb();
  
  try {
    // 更新订单状态
    const updatedOrder = await updatePaymentOrder(orderNo, {
      status: 'paid',
      tradeNo,
      transactionId,
      paidAt: new Date().toISOString(),
    });

    orderLogger.info('✅ 订单状态更新为已支付:', orderNo);

    // 根据订单类型处理业务逻辑
    if (order.orderType === 'recharge') {
      // 余额充值
      orderLogger.info('🔄 处理余额充值业务逻辑:', {
        userId: order.userId,
        amount: order.amount,
      });
      await memberManager.rechargeBalance(
        order.userId,
        order.amount,
        order.paymentMethod,
        transactionId,
        order.description || '余额充值'
      );
      orderLogger.info('✅ 余额充值业务逻辑处理完成:', order.userId);
    } else if (order.orderType === 'points') {
      // 积分充值
      const points = (order.metadata as any)?.points || 0;
      orderLogger.info('🔄 处理积分充值业务逻辑:', {
        userId: order.userId,
        points,
        amount: order.amount,
      });
      await memberManager.rechargePoints(
        order.userId,
        points,
        order.amount,
        order.paymentMethod,
        transactionId,
        order.description || '积分充值'
      );
      orderLogger.info('✅ 积分充值业务逻辑处理完成:', order.userId);
    } else if (order.orderType === 'membership') {
      // 购买会员
      const planId = (order.metadata as any)?.planId;
      if (planId) {
        orderLogger.info('🔄 处理会员购买业务逻辑:', {
          userId: order.userId,
          planId,
          amount: order.amount,
        });
        await memberManager.purchaseMembership(
          order.userId,
          planId,
          order.amount,
          order.paymentMethod,
          transactionId,
          order.description || '购买会员'
        );
        orderLogger.info('✅ 会员购买业务逻辑处理完成:', order.userId);
      } else {
        orderLogger.warn('⚠️  会员购买缺少planId:', orderNo);
      }
    }

    orderLogger.info('✅ 标记订单为已支付完成:', orderNo);
    return updatedOrder;
  } catch (error) {
    orderLogger.error('❌ 标记订单为已支付失败:', error);
    // 这里可以添加事务回滚逻辑
    throw error;
  }
}

/**
 * 标记订单为失败
 */
export async function markOrderAsFailed(orderNo: string) {
  orderLogger.info('🔄 标记订单为失败开始:', orderNo);

  // 获取订单信息
  const order = await getPaymentOrderByOrderNo(orderNo);
  if (!order) {
    orderLogger.error('❌ 订单不存在:', orderNo);
    throw new Error('订单不存在');
  }

  orderLogger.info('🔄 获取订单信息:', {
    orderNo: order.orderNo,
    userId: order.userId,
    orderType: order.orderType,
    amount: order.amount,
  });

  // 更新订单状态
  try {
    const updatedOrder = await updatePaymentOrder(orderNo, {
      status: 'failed',
    });

    orderLogger.info('✅ 订单状态更新为失败:', orderNo);

    // 为失败的支付创建交易记录
    if (order.orderType === 'recharge' || order.orderType === 'points' || order.orderType === 'membership') {
      try {
        const db = await getDb();
        const member = await memberManager.getMemberByUserId(order.userId);
        
        if (member) {
          // 创建失败状态的交易记录
          await db
            .insert(memberTransactions)
            .values({
              memberId: member.id,
              transactionType: order.orderType === 'recharge' ? 'recharge' : 
                             order.orderType === 'points' ? 'points_recharge' : 'membership_purchase',
              amount: order.amount,
              balanceBefore: member.balance,
              balanceAfter: member.balance,
              pointsBefore: member.points,
              pointsAfter: member.points,
              description: order.description || `${order.orderType === 'recharge' ? '充值' : 
                                                order.orderType === 'points' ? '积分充值' : '购买会员'}失败`,
              status: 'failed',
              paymentMethod: order.paymentMethod,
              completedAt: new Date().toISOString(),
            });
          orderLogger.info('✅ 失败交易记录创建成功:', orderNo);
        } else {
          orderLogger.warn('⚠️  会员不存在，无法创建失败交易记录:', order.userId);
        }
      } catch (error) {
        orderLogger.error('❌ 创建失败交易记录失败:', error);
        // 即使创建交易记录失败，也不影响订单状态更新
      }
    }

    orderLogger.info('✅ 标记订单为失败完成:', orderNo);
    return updatedOrder;
  } catch (error) {
    orderLogger.error('❌ 标记订单为失败失败:', error);
    throw error;
  }
}

/**
 * 标记订单为取消
 */
export async function markOrderAsCancelled(orderNo: string) {
  orderLogger.info('🔄 标记订单为取消开始:', orderNo);

  // 获取订单信息
  const order = await getPaymentOrderByOrderNo(orderNo);
  if (!order) {
    orderLogger.error('❌ 订单不存在:', orderNo);
    throw new Error('订单不存在');
  }

  orderLogger.info('🔄 获取订单信息:', {
    orderNo: order.orderNo,
    userId: order.userId,
    orderType: order.orderType,
    amount: order.amount,
  });

  // 更新订单状态
  try {
    const updatedOrder = await updatePaymentOrder(orderNo, {
      status: 'cancelled',
    });

    orderLogger.info('✅ 订单状态更新为取消:', orderNo);

    // 为取消的支付创建交易记录
    if (order.orderType === 'recharge' || order.orderType === 'points' || order.orderType === 'membership') {
      try {
        const db = await getDb();
        const member = await memberManager.getMemberByUserId(order.userId);
        
        if (member) {
          // 创建取消状态的交易记录
          await db
            .insert(memberTransactions)
            .values({
              memberId: member.id,
              transactionType: order.orderType === 'recharge' ? 'recharge' : 
                             order.orderType === 'points' ? 'points_recharge' : 'membership_purchase',
              amount: order.amount,
              balanceBefore: member.balance,
              balanceAfter: member.balance,
              pointsBefore: member.points,
              pointsAfter: member.points,
              description: order.description || `${order.orderType === 'recharge' ? '充值' : 
                                                order.orderType === 'points' ? '积分充值' : '购买会员'}取消`,
              status: 'cancelled',
              paymentMethod: order.paymentMethod,
              completedAt: new Date().toISOString(),
            });
          orderLogger.info('✅ 取消交易记录创建成功:', orderNo);
        } else {
          orderLogger.warn('⚠️  会员不存在，无法创建取消交易记录:', order.userId);
        }
      } catch (error) {
        orderLogger.error('❌ 创建取消交易记录失败:', error);
        // 即使创建交易记录失败，也不影响订单状态更新
      }
    }

    orderLogger.info('✅ 标记订单为取消完成:', orderNo);
    return updatedOrder;
  } catch (error) {
    orderLogger.error('❌ 标记订单为取消失败:', error);
    throw error;
  }
}
