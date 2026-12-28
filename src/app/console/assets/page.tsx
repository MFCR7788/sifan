import AssetsBoard from '@/components/console/AssetsBoard';
import { requireConsolePage } from '@/lib/console/guard';
import { getConsoleModule } from '@/lib/console/modules';

/**
 * M3 素材库（服务端守卫）
 *
 * 页面级鉴权：ops 及以上；数据级鉴权由 /api/console/content/assets* 再校验一次。
 */
export default async function AssetsModulePage() {
  await requireConsolePage('ops', '/console', '/assets');
  const mod = getConsoleModule('/assets');

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold text-gray-900">{mod?.name ?? '素材库'}</h2>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[0.62rem] text-emerald-700">
            素材登记可用
          </span>
        </div>
        <p className="mt-1.5 text-sm text-gray-600">
          {mod?.desc ?? '媒体上传、分类、检索、引用反查'}
        </p>
      </header>
      <AssetsBoard />
    </div>
  );
}
