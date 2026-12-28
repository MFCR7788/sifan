import { NextRequest, NextResponse } from 'next/server';
import { requireConsoleAdmin } from '@/lib/api-auth';
import { listAudit } from '@/lib/console/permissions';

/**
 * M8 权限管理 · 变更审计
 *
 *   GET /api/console/permissions/audit?limit=50
 *       → { items: [{ id, actorName, action, target, before, after, createdAt }] }
 */
const ACTION_LABEL: Record<string, string> = {
  'role.create': '新建角色',
  'role.update': '修改角色',
  'role.delete': '删除角色',
  'grant.set': '人员例外授权',
  'grant.clear': '清除例外授权',
  'user.role': '改派角色',
  'template.update': '修改平台模板',
  'brand.update': '修改品牌变量',
  'brand.create': '新增品牌变量',
  'brand.delete': '删除品牌变量',
};

export async function GET(request: NextRequest) {
  const guard = await requireConsoleAdmin(request);
  if (!guard.ok) return guard.response;

  try {
    const limit = Number(request.nextUrl.searchParams.get('limit') ?? 50) || 50;
    const rows = await listAudit(limit);
    return NextResponse.json(
      {
        items: rows.map((r) => ({
          id: r.id,
          actorId: r.actorId,
          actorName: r.actorName,
          action: r.action,
          actionLabel: ACTION_LABEL[r.action] ?? r.action,
          target: r.target,
          before: r.before ?? null,
          after: r.after ?? null,
          createdAt: r.createdAt,
        })),
        count: rows.length,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[permissions/audit] 查询失败', err);
    return NextResponse.json({ error: '查询审计失败' }, { status: 500 });
  }
}
