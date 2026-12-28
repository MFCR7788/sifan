import NotificationsBoard from '@/components/console/NotificationsBoard';
import { requireConsolePage } from '@/lib/console/guard';
import { getConsoleModule } from '@/lib/console/modules';

/**
 * M9 通知中心（服务端守卫）
 *
 * 页面级鉴权：ops 及以上；数据级鉴权由 /api/console/notifications* 再校验。
 */
export default async function NotificationsModulePage() {
  await requireConsolePage('ops', '/console', '/notifications');
  const mod = getConsoleModule('/notifications');

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold text-gray-900">{mod?.name ?? '通知中心'}</h2>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[0.62rem] text-emerald-700">
            飞书推送可用
          </span>
        </div>
        <p className="mt-1.5 text-sm text-gray-600">
          {mod?.desc ?? '到点提醒、发布失败、GEO 异常 → 飞书 + 站内'}
        </p>
      </header>
      <NotificationsBoard />
    </div>
  );
}
