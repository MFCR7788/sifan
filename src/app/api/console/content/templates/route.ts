import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { TEMPLATE_PRESETS, validateSlots } from '@/lib/console/schedule-templates';
import { listTemplates, createTemplate } from '@/lib/console/templates-repo';

/**
 * M1-3 · 排期周模板 列表 / 新建
 *
 *   GET  /api/console/content/templates
 *        → { presets: 内置模板（只读）, templates: 自定义模板（入库） }
 *   POST /api/console/content/templates  { name, slots:[{day,time,platform,note?}], note? }
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const templates = await listTemplates();
    return NextResponse.json({ presets: TEMPLATE_PRESETS, templates, count: templates.length });
  } catch (err) {
    console.error('[content/templates] 查询失败', err);
    return NextResponse.json({ error: '查询排期模板失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: '请求体必须是 JSON' }, { status: 400 });
  }
  if (typeof raw !== 'object' || raw === null) {
    return NextResponse.json({ error: '请求体必须是对象' }, { status: 400 });
  }
  const body = raw as Record<string, unknown>;

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) return NextResponse.json({ error: '模板名称必填' }, { status: 400 });
  if (name.length > 100) return NextResponse.json({ error: '模板名称不超过 100 字' }, { status: 400 });

  const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 300) : null;

  const parsed = validateSlots(body.slots);
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    const template = await createTemplate({ name, slots: parsed.slots, note }, guard.user.id);
    return NextResponse.json({ template }, { status: 201 });
  } catch (err) {
    console.error('[content/templates] 创建失败', err);
    return NextResponse.json({ error: '创建排期模板失败' }, { status: 500 });
  }
}
