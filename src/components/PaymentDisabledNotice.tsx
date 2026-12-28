'use client';

import Link from 'next/link';

/**
 * 支付功能冻结提示（2026-12-28）
 *
 * 支付/充值入口在前端默认隐藏（paymentEnabledForUi 为 false 时），
 * 直接访问旧链接会看到这张「暂未开通」提示页。
 */
export default function PaymentDisabledNotice() {
  return (
    <div className="min-h-screen bg-ink flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 text-center">
        <h1 className="text-2xl font-bold text-gray-900 mb-3">支付功能暂未开通</h1>
        <p className="text-gray-600 mb-6">
          在线充值 / 支付功能正在升级中，暂时无法使用。如有需要请联系客服协助。
        </p>
        <Link
          href="/"
          className="inline-block px-6 py-3 bg-snow text-white rounded-lg font-semibold hover:opacity-85 transition"
        >
          返回首页
        </Link>
      </div>
    </div>
  );
}
