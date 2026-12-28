import ModuleScaffold from '@/components/console/ModuleScaffold';
import { requireConsolePage } from '@/lib/console/guard';

/**
 * Dashboard 模块页（服务端守卫）
 *
 * 页面级鉴权：ops 及以上角色才可访问。
 * 数据级鉴权由各模块自己的 API 再校验一次。
 */
export default async function DashboardModulePage() {
  await requireConsolePage('ops');
  return <ModuleScaffold href="/dashboard" />;
}
