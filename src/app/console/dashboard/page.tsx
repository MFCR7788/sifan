import DashboardBoard from '@/components/console/DashboardBoard';
import { requireConsolePage } from '@/lib/console/guard';
import { getConsoleModule } from '@/lib/console/modules';

/**
 * M5 数据看板（服务端守卫）
 *
 * 页面级鉴权：ops 及以上；数据由 /api/console/stats 现算。
 */
export default async function DashboardModulePage() {
  await requireConsolePage('ops', '/console', '/dashboard');
  const mod = getConsoleModule('/dashboard');

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold text-gray-900">{mod?.name ?? '数据看板'}</h2>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[0.62rem] text-emerald-700">
            看板可用
          </span>
        </div>
        <p className="mt-1.5 text-sm text-gray-600">
          {mod?.desc ?? '今日运营状态、发布效果与排期进度'}
        </p>
      </header>
      <DashboardBoard />
    </div>
  );
}
