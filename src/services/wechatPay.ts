import WxPay from 'wechatpay-node-v3';
import fs from 'fs';
import { logger } from '@/utils/logger';

const payLogger = logger.withContext('wechat-pay');

// 初始化微信支付实例
let pay: WxPay | null = null;

try {
  const privateKeyPath = process.env.WECHAT_PAY_PRIVATE_KEY_PATH || '';
  const certPath = process.env.WECHAT_PAY_CERT_PATH || '';

  // 2026-12-28 安全整改：不再打印证书路径 / 商户号等配置细节
  payLogger.debug('微信支付 SDK 初始化', {
    hasPrivateKey: fs.existsSync(privateKeyPath),
    hasCert: fs.existsSync(certPath),
    hasApiV3Key: !!process.env.WECHAT_PAY_API_V3_KEY,
    hasSerialNo: !!process.env.WECHAT_PAY_SERIAL_NO,
  });

  const privateKeyContent = fs.existsSync(privateKeyPath)
    ? fs.readFileSync(privateKeyPath)
    : Buffer.from('');

  const config: any = {
    appid: process.env.WECHAT_PAY_APPID || '',
    mchid: process.env.WECHAT_PAY_MCHID || '',
    privateKey: privateKeyContent,
  };

  if (process.env.WECHAT_PAY_SERIAL_NO) {
    config.serial_no = process.env.WECHAT_PAY_SERIAL_NO;
  }

  if (fs.existsSync(certPath)) {
    config.publicKey = fs.readFileSync(certPath);
  }

  pay = new WxPay(config);
  payLogger.info('微信支付 SDK 初始化成功');
} catch (error: any) {
  payLogger.error('微信支付 SDK 初始化失败，支付功能不可用', error);
}

export interface CreateOrderParams {
  description: string;
  out_trade_no: string;
  amount: number; // 单位：分
}

export interface CreateOrderResult {
  code_url: string;
  prepay_id: string;
}

/**
 * 创建微信支付 Native Pay 订单
 */
export async function createWechatNativePay(
  params: CreateOrderParams
): Promise<CreateOrderResult> {
  if (!pay) {
    const errorMsg = '微信支付未初始化，请检查证书配置和环境变量';
    payLogger.error(errorMsg);
    throw new Error(errorMsg);
  }

  try {
    const result = await pay.transactions_native({
      description: params.description,
      out_trade_no: params.out_trade_no,
      notify_url: `${process.env.NEXT_PUBLIC_BASE_URL}/api/payment/wechat/notify`,
      amount: {
        total: params.amount,
        currency: 'CNY',
      },
    }) as any;

    // 尝试从不同的字段中获取 code_url
    let codeUrl = result?.code_url;
    if (!codeUrl && result?.data?.code_url) {
      codeUrl = result.data.code_url;
    }

    if (!codeUrl) {
      payLogger.error('微信支付 API 返回的 code_url 为空', undefined, {
        outTradeNo: params.out_trade_no,
      });
      throw new Error('微信支付接口返回数据异常：缺少 code_url');
    }

    return {
      code_url: codeUrl,
      prepay_id: result?.prepay_id || '',
    };
  } catch (error: any) {
    payLogger.error('微信支付下单失败', error, { outTradeNo: params.out_trade_no });
    throw new Error(error.message || '创建微信支付订单失败');
  }
}

/**
 * 查询微信支付订单
 */
export async function queryWechatOrder(orderNo: string) {
  if (!pay) {
    throw new Error('微信支付未初始化');
  }

  try {
    const result = await pay.query({ out_trade_no: orderNo });
    return result;
  } catch (error: any) {
    payLogger.error('微信支付查询失败', error);
    throw new Error(error.message || '查询微信支付订单失败');
  }
}

/**
 * 关闭微信支付订单
 */
export async function closeWechatOrder(orderNo: string) {
  if (!pay) {
    throw new Error('微信支付未初始化');
  }

  try {
    const result = await (pay as any).close({
      out_trade_no: orderNo,
    });
    return result;
  } catch (error: any) {
    payLogger.error('微信支付关单失败', error);
    throw new Error(error.message || '关闭微信支付订单失败');
  }
}

/**
 * 退款
 */
export async function refundWechatOrder(
  out_trade_no: string,
  out_refund_no: string,
  total: number,
  refund: number
) {
  if (!pay) {
    throw new Error('微信支付未初始化');
  }

  try {
    const result = await (pay as any).refunds.create({
      out_trade_no,
      out_refund_no,
      notify_url: `${process.env.NEXT_PUBLIC_BASE_URL}/api/payment/wechat/refund/notify`,
      amount: {
        refund,
        total,
        currency: 'CNY',
      },
    });
    return result;
  } catch (error: any) {
    payLogger.error('微信支付退款失败', error);
    throw new Error(error.message || '微信退款失败');
  }
}
