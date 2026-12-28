import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { CONSOLE_MODULES } from '@/lib/console/modules';

/**
 * 中台模块清单接口
 *
 * 这是骨架阶段的第一个 API，作用有三个：
 *   1. 验证服务端鉴权链路（requireOps）真的生效；
 *   2. 给前端提供模块注册表，避免前后端各写一份；
 *   3. 作为后续模块 API 的样板：先鉴权，再取数，最后返回。
 *
 * ⚠️ 会员（member）访问必须 403 —— 前端菜单隐藏只是体验层，
 *    真正的边界在这里。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  return NextResponse.json({
    modules: CONSOLE_MODULES.map((m) => ({
      id: m.id,
      name: m.name,
      href: m.href,
      desc: m.desc,
      icon: m.icon,
      group: m.group,
      phase: m.phase,
      requiredRole: m.requiredRole,
      dependsOn: m.dependsOn ?? [],
      features: m.features,
    })),
    viewer: {
      id: guard.user.id,
      name: guard.user.name,
      role: guard.user.role,
      roleKey: guard.user.roleKey,
      modules: guard.user.modules,
    },
  });
}
