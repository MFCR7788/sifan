import ReferralBoard from '@/components/console/ReferralBoard';
import { requireConsolePage } from '@/lib/console/guard';
import { getConsoleModule } from '@/lib/console/modules';

/**
 * M10 客户裂变（服务端守卫）
 *
 * 页面级鉴权：ops + M10 模块；数据级鉴权由 /api/console/referral/* 再校验。
 */
export default async function ReferralModulePage() {
  await requireConsolePage('ops', '/console', '/referral');
  const mod = getConsoleModule('/referral');

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold text-gray-900">{mod?.name ?? '客户裂变'}</h2>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[0.62rem] text-emerald-700">
            短链与海报可用
          </span>
        </div>
        <p className="mt-1.5 text-sm text-gray-600">
          {mod?.desc ?? '已发布内容转分享物料，带参短链 + 海报'}
        </p>
      </header>
      <ReferralBoard />
    </div>
  );
}
