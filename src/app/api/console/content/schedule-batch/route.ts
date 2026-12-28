import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { findPreset, buildSlotPlan, type PlanMaster } from '@/lib/console/schedule-templates';
import { getTemplate } from '@/lib/console/templates-repo';
import { getMaster, listEntries, createEntriesBulk } from '@/lib/console/content-repo';
import { isDateStr, todayShanghai, weekStartOf, weekRangeIso, addDays } from '@/lib/console/content-dates';
import type { ScheduleSlot } from '@/storage/database/shared/schema';

/**
 * M1-3 · 批量生成排期（周模板一键铺 7 天）
 *
 *   POST /api/console/content/schedule-batch
 *        { weekStart?: 'YYYY-MM-DD'（任意一天，自动归周一）,
 *          templateId: 'builtin:standard' | <自定义模板 id>,
 *          masterIds: [母版 id, ...]（按顺序轮流分配到槽位）,
 *          status?: 'draft' | 'pending_review'（默认 draft）,
 *          dryRun?: boolean（默认 true = 只预览不写库；确认生成须显式传 false） }
 *
 * 跳过策略：该平台当天已有未取消条目 → 该槽位跳过，不覆盖既有安排。
 * 预览与提交走同一套 buildSlotPlan，避免「预览一套、落库另一套」。
 */
const ALLOWED_STATUS = new Set(['draft', 'pending_review']);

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

  // ── 周 ────────────────────────────────────────────────
  let weekStart: string;
  if (typeof body.weekStart === 'string' && body.weekStart.trim()) {
    if (!isDateStr(body.weekStart.trim())) {
      return NextResponse.json({ error: 'weekStart 须为 YYYY-MM-DD' }, { status: 400 });
    }
    weekStart = weekStartOf(body.weekStart.trim());
  } else {
    weekStart = weekStartOf(todayShanghai());
  }

  // ── 模板 ──────────────────────────────────────────────
  const templateId = typeof body.templateId === 'string' ? body.templateId.trim() : '';
  if (!templateId) return NextResponse.json({ error: 'templateId 必填' }, { status: 400 });

  let templateName: string;
  let slots: ScheduleSlot[];
  if (templateId.startsWith('builtin:')) {
    const preset = findPreset(templateId);
    if (!preset) return NextResponse.json({ error: '内置模板不存在' }, { status: 404 });
    templateName = preset.name;
    slots = preset.slots;
  } else {
    let tpl;
    try {
      tpl = await getTemplate(templateId);
    } catch (err) {
      console.error('[schedule-batch] 查模板失败', err);
      return NextResponse.json({ error: '查询模板失败' }, { status: 500 });
    }
    if (!tpl) return NextResponse.json({ error: '排期模板不存在' }, { status: 404 });
    templateName = tpl.name;
    slots = Array.isArray(tpl.slots) ? tpl.slots : [];
  }
  if (slots.length === 0) return NextResponse.json({ error: '模板没有槽位' }, { status: 400 });

  // ── 母版池 ─────────────────────────────────────────────
  if (!Array.isArray(body.masterIds) || body.masterIds.length === 0) {
    return NextResponse.json({ error: '至少选 1 个母版' }, { status: 400 });
  }
  const ids: string[] = [];
  for (const v of body.masterIds) {
    if (typeof v !== 'string' || !v.trim()) {
      return NextResponse.json({ error: 'masterIds 必须是非空字符串数组' }, { status: 400 });
    }
    if (!ids.includes(v.trim())) ids.push(v.trim());
  }
  if (ids.length > 20) return NextResponse.json({ error: '一次最多用 20 个母版轮流铺排' }, { status: 400 });

  let masters: PlanMaster[];
  try {
    const loaded = await Promise.all(ids.map((id) => getMaster(id)));
    const missing = ids.filter((_, i) => !loaded[i]);
    if (missing.length) {
      return NextResponse.json({ error: `母版不存在：${missing.join('、')}` }, { status: 404 });
    }
    masters = loaded.map((m) => ({ id: (m as { id: string }).id, title: (m as { title: string }).title }));
  } catch (err) {
    console.error('[schedule-batch] 查母版失败', err);
    return NextResponse.json({ error: '查询母版失败' }, { status: 500 });
  }

  // ── 状态 ──────────────────────────────────────────────
  const status = typeof body.status === 'string' && body.status ? body.status : 'draft';
  if (!ALLOWED_STATUS.has(status)) {
    return NextResponse.json({ error: 'status 只能是 draft 或 pending_review' }, { status: 400 });
  }

  // 默认只预览；要落库必须显式 dryRun: false
  const dryRun = body.dryRun !== false;

  try {
    const { from, to } = weekRangeIso(weekStart);
    const existing = await listEntries({ from, to, limit: 1000 });
    const plan = buildSlotPlan(
      weekStart,
      slots,
      masters,
      existing.map((e) => ({ platform: e.platform, plannedAt: e.plannedAt, status: e.status }))
    );

    const template = { id: templateId, name: templateName };
    const weekEnd = addDays(weekStart, 6);

    if (dryRun) {
      return NextResponse.json({
        dryRun: true,
        weekStart,
        weekEnd,
        template,
        status,
        ...plan,
      });
    }

    const toCreate = plan.rows.filter((r) => r.action === 'create');
    const created = await createEntriesBulk(
      toCreate.map((r) => ({
        masterId: r.masterId,
        platform: r.platform,
        title: r.title,
        status: status as 'draft' | 'pending_review',
        plannedAt: r.plannedAt,
        notes: `模板铺排（${templateName}）`,
      })),
      guard.user.id
    );

    return NextResponse.json(
      {
        dryRun: false,
        weekStart,
        weekEnd,
        template,
        status,
        created: created.length,
        skipped: plan.summary.willSkip,
        summary: plan.summary,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[schedule-batch] 生成失败', err);
    return NextResponse.json({ error: dryRun ? '预览铺排失败' : '批量生成排期失败' }, { status: 500 });
  }
}
