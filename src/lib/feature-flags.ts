/**
 * 功能开关（2026-12-28 安全整改）
 *
 * 支付功能暂未开通（BOSS 决策）：支付/充值相关对外接口在入口处按此开关拦截。
 * 关闭时不执行任何业务逻辑、不查库，直接返回 404。
 *
 * 生产默认关闭：只有显式设置 PAYMENT_ENABLED=true 才放行。
 * ⚠️ 第二阶段开通支付前，请先完成 docs/支付开通前待办.md 里的 5 项改造
 *    （支付宝验签、微信验签与 AES-256-GCM 解密、回调金额比对、状态幂等、余额原子更新）。
 */
export const paymentEnabled = process.env.PAYMENT_ENABLED === 'true';

/**
 * 前端（浏览器）可见的支付开关。
 * NEXT_PUBLIC_* 变量在构建期内联，未配置时为 false —— 前端默认隐藏一切支付/充值入口。
 * 第二阶段开通支付时需同时设置 PAYMENT_ENABLED=true 与 NEXT_PUBLIC_PAYMENT_ENABLED=true。
 */
export const paymentEnabledForUi = process.env.NEXT_PUBLIC_PAYMENT_ENABLED === 'true';

/** 支付冻结时的统一错误文案 */
export const PAYMENT_DISABLED_ERROR = '支付功能暂未开通';
