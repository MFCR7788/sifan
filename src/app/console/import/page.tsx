import ImportBoard from '@/components/console/ImportBoard';
import { requireConsolePage } from '@/lib/console/guard';
import { getConsoleModule } from '@/lib/console/modules';

/**
 * M11 数据导入（服务端守卫）
 *
 * 页面级鉴权：ops 及以上；数据级鉴权由 /api/console/content/metrics* 再校验。
 */
export default async function ImportModulePage() {
  await requireConsolePage('ops', '/console', '/import');
  const mod = getConsoleModule('/import');

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold text-gray-900">{mod?.name ?? '数据导入'}</h2>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[0.62rem] text-emerald-700">
            每日指标导入可用
          </span>
        </div>
        <p className="mt-1.5 text-sm text-gray-600">
          {mod?.desc ?? '多平台原始数据入库，统一口径'}
        </p>
      </header>
      <ImportBoard />
    </div>
  );
}
