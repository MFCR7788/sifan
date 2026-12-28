import { NextRequest, NextResponse } from 'next/server';
import { requireConsoleAdmin } from '@/lib/api-auth';
import { getPlatformTemplates, savePlatformTemplate } from '@/lib/console/permissions';

/**
 * M8 权限管理 · 平台模板配置（标题 / 正文 / 标签上限 + 图片规格）
 *
 *   GET /api/console/permissions/templates
 *       → { templates: PlatformTemplateView[] }
 *   PUT /api/console/permissions/templates
 *       { platform, titleMax, bodyMax, hashtagMax, imageSpec?, notes? }
 *
 * 这些上限被 M2 平台适配引擎读取（adapt.ts），改完立即生效，不用发版。
 */
export async function GET(request: NextRequest) {
  const guard = await requireConsoleAdmin(request);
  if (!guard.ok) return guard.response;

  try {
    const templates = await getPlatformTemplates();
    return NextResponse.json({ templates }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[permissions/templates] 查询失败', err);
    return NextResponse.json({ error: '查询平台模板失败' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const guard = await requireConsoleAdmin(request);
  if (!guard.ok) return guard.response;

  try {
    const body = await request.json();
    const platform = typeof body?.platform === 'string' ? body.platform : '';
    if (!platform) return NextResponse.json({ error: '缺少 platform' }, { status: 400 });
    const res = await savePlatformTemplate(
      platform,
      {
        titleMax: body.titleMax,
        bodyMax: body.bodyMax,
        hashtagMax: body.hashtagMax,
        imageSpec: typeof body.imageSpec === 'string' ? body.imageSpec : undefined,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
      },
      { id: guard.user.id, name: guard.user.name }
    );
    if (!res.ok) return NextResponse.json({ error: res.message }, { status: res.status });
    const templates = await getPlatformTemplates();
    return NextResponse.json({ platform: res.template.platform, templates });
  } catch (err) {
    console.error('[permissions/templates] 保存失败', err);
    return NextResponse.json({ error: '保存平台模板失败' }, { status: 500 });
  }
}
