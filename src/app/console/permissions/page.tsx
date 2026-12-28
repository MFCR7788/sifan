import ModuleScaffold from '@/components/console/ModuleScaffold';
import { requireConsolePage } from '@/lib/console/guard';

/**
 * Permissions 模块页（服务端守卫）
 *
 * 页面级鉴权：admin 及以上角色才可访问。
 * 数据级鉴权由各模块自己的 API 再校验一次。
 */
export default async function PermissionsModulePage() {
  await requireConsolePage('admin');
  return <ModuleScaffold href="/permissions" />;
}
