import PublishBoard from '@/components/console/PublishBoard';
import { requireConsolePage } from '@/lib/console/guard';
import { getConsoleModule } from '@/lib/console/modules';

/**
 * M4 发布闸门（服务端守卫）
 *
 * 页面级鉴权：ops 及以上角色才可访问；数据级鉴权由 /api/console/content/publish
 * 与 /api/console/content/accounts 再校验一次。
 */
export default async function PublishModulePage() {
  await requireConsolePage('ops', '/console', '/publish');
  const mod = getConsoleModule('/publish');

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold text-gray-900">{mod?.name ?? '发布闸门'}</h2>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[0.62rem] text-emerald-700">
            闸门队列可用
          </span>
        </div>
        <p className="mt-1.5 text-sm text-gray-600">
          {mod?.desc ?? '到点提醒，人工确认后发布'}
        </p>
      </header>
      <PublishBoard />
    </div>
  );
}
