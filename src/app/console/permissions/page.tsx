import PermissionsBoard from '@/components/console/PermissionsBoard';
import { requireConsolePage } from '@/lib/console/guard';
import { getConsoleModule } from '@/lib/console/modules';

/**
 * M8 权限管理（服务端守卫）
 *
 * 页面级鉴权：admin 级别 + M8 模块；数据级鉴权由 /api/console/permissions/* 再校验。
 */
export default async function PermissionsModulePage() {
  await requireConsolePage('admin', '/console', '/permissions');
  const mod = getConsoleModule('/permissions');

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold text-gray-900">{mod?.name ?? '权限管理'}</h2>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[0.62rem] text-emerald-700">
            角色矩阵可用
          </span>
        </div>
        <p className="mt-1.5 text-sm text-gray-600">
          {mod?.desc ?? '角色 × 功能 × 平台 三维可自定义矩阵'}
        </p>
      </header>
      <PermissionsBoard />
    </div>
  );
}
