import { NextRequest, NextResponse } from 'next/server';
import { requireConsoleAdmin } from '@/lib/api-auth';
import { listRoles, createRole, logAudit, ALL_MODULES } from '@/lib/console/permissions';
import { CONSOLE_MODULES } from '@/lib/console/modules';

/**
 * M8 权限管理 · 角色列表 / 新建角色
 *
 *   GET  /api/console/permissions/roles
 *        → { roles, modules: [{id,name,icon,group}], allModules }
 *   POST /api/console/permissions/roles
 *        { key, name, description?, level: 1|2|3, modules: ['M1',...] }
 */
export async function GET(request: NextRequest) {
  const guard = await requireConsoleAdmin(request);
  if (!guard.ok) return guard.response;

  try {
    const roles = await listRoles();
    return NextResponse.json(
      {
        roles,
        modules: CONSOLE_MODULES.map((m) => ({
          id: m.id,
          name: m.name,
          icon: m.icon,
          group: m.group,
          href: m.href,
        })),
        allModules: ALL_MODULES,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[permissions/roles] 查询失败', err);
    return NextResponse.json({ error: '查询角色失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireConsoleAdmin(request);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const res = await createRole(body || {}, guard.user.id);
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    await logAudit(
      { id: guard.user.id, name: guard.user.name },
      'role.create',
      `角色：${res.role.name}（${res.role.key}）`,
      null,
      res.role
    );
    return NextResponse.json({ role: res.role }, { status: 201 });
  } catch (err) {
    console.error('[permissions/roles] 新建失败', err);
    return NextResponse.json({ error: '新建角色失败' }, { status: 500 });
  }
}
