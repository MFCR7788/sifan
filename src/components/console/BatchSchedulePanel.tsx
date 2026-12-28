'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PLATFORMS } from '@/lib/console/platforms';

/**
 * M1-3 · 一键铺排面板（周模板 × 母版池 → 本周 7 天条目）
 *
 * 挂在周视图顶部。流程：选模板 + 勾母版池 → 预览（不写库）→ 确认生成。
 * 预览与提交都走 POST /api/console/content/schedule-batch，
 * 预览用 dryRun:true，提交显式传 dryRun:false。
 * 任何输入改动都会清空预览，避免「改了母版还按旧预览生成」。
 */

interface Slot {
  day: number;
  time: string;
  platform: string;
  note?: string;
}

interface TemplateItem {
  id: string;
  name: string;
  desc?: string;
  builtin?: boolean;
  slots: Slot[];
  note?: string | null;
}

interface MasterItem {
  id: string;
  title: string;
  status: string;
  geoScore: number | null;
  entryCount: number;
}

interface PlanRow {
  index: number;
  date: string;
  day: number;
  weekday: string;
  time: string;
  plannedAt: string;
  platform: string;
  platformLabel: string;
  masterId: string;
  masterTitle: string;
  title: string;
  note?: string;
  action: 'create' | 'skip';
  skipReason?: string;
}

interface PlanResult {
  dryRun: boolean;
  weekStart: string;
  weekEnd: string;
  template: { id: string; name: string };
  status: string;
  rows: PlanRow[];
  summary: { total: number; willCreate: number; willSkip: number };
}

interface Props {
  weekStart: string;
  onCreated: () => void;
}

const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

const field =
  'mt-0.5 w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-900 outline-none focus:border-gray-900';

export default function BatchSchedulePanel({ weekStart, onCreated }: Props) {
  const [presets, setPresets] = useState<TemplateItem[]>([]);
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [masters, setMasters] = useState<MasterItem[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);

  const [templateId, setTemplateId] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [status, setStatus] = useState<'draft' | 'pending_review'>('draft');

  const [preview, setPreview] = useState<PlanResult | null>(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<'ok' | 'err'>('ok');

  // 自定义模板编辑器
  const [editorOpen, setEditorOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplSlots, setTplSlots] = useState<Slot[]>([{ day: 1, time: '12:00', platform: 'xiaohongshu' }]);
  const [tplSaving, setTplSaving] = useState(false);

  const loadTemplates = useCallback(async () => {
    setTemplatesLoading(true);
    try {
      const res = await fetch('/api/console/content/templates', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '加载模板失败');
      setPresets(json.presets ?? []);
      setTemplates(json.templates ?? []);
      setTemplateId((cur) => cur || json.presets?.[0]?.id || '');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '加载模板失败');
      setNoticeTone('err');
    } finally {
      setTemplatesLoading(false);
    }
  }, []);

  const loadMasters = useCallback(async () => {
    try {
      const res = await fetch('/api/console/content/masters?limit=100', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok) setMasters(json.items ?? []);
    } catch {
      /* 母版列表加载失败不阻塞模板选择 */
    }
  }, []);

  useEffect(() => {
    loadTemplates();
    loadMasters();
  }, [loadTemplates, loadMasters]);

  // 输入变化 → 清空预览
  useEffect(() => {
    setPreview(null);
  }, [weekStart, templateId, status, picked]);

  const allTemplates = [...presets, ...templates];
  const currentTpl = allTemplates.find((t) => t.id === templateId);
  const isCustom = !!currentTpl && !currentTpl.builtin;

  function say(msg: string, tone: 'ok' | 'err' = 'ok') {
    setNotice(msg);
    setNoticeTone(tone);
  }

  function toggleMaster(id: string) {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function run(dryRun: boolean) {
    if (!templateId) {
      say('先选一个周模板', 'err');
      return;
    }
    if (picked.length === 0) {
      say('至少勾选 1 个母版（母版池会按顺序轮流分配到 7 天槽位）', 'err');
      return;
    }
    setBusy(dryRun ? 'preview' : 'create');
    setNotice('');
    try {
      const res = await fetch('/api/console/content/schedule-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weekStart,
          templateId,
          masterIds: picked,
          status,
          dryRun,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '操作失败');
      if (dryRun) {
        setPreview(json as PlanResult);
        if (json.summary.willCreate === 0) {
          say(`模板共 ${json.summary.total} 个槽位，本周全部已有排期，没有需要生成的条目`, 'ok');
        }
      } else {
        setPreview(null);
        say(`已生成 ${json.created} 条排期${json.skipped ? `，跳过 ${json.skipped} 条（该平台当天已排）` : ''}`);
        setNoticeTone('ok');
        onCreated();
      }
    } catch (e) {
      say(e instanceof Error ? e.message : '操作失败', 'err');
    } finally {
      setBusy('');
    }
  }

  function openEditor() {
    setTplName('');
    setTplSlots(
      currentTpl ? currentTpl.slots.map((s) => ({ ...s })) : [{ day: 1, time: '12:00', platform: 'xiaohongshu' }]
    );
    setEditorOpen(true);
  }

  async function saveTemplate() {
    if (!tplName.trim()) {
      say('给模板起个名字', 'err');
      return;
    }
    setTplSaving(true);
    try {
      const res = await fetch('/api/console/content/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tplName.trim(), slots: tplSlots }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '保存模板失败');
      setEditorOpen(false);
      await loadTemplates();
      if (json.template?.id) setTemplateId(json.template.id);
      say('自定义模板已保存，已选中');
      setNoticeTone('ok');
    } catch (e) {
      say(e instanceof Error ? e.message : '保存模板失败', 'err');
    } finally {
      setTplSaving(false);
    }
  }

  async function removeTemplate() {
    if (!currentTpl || currentTpl.builtin) return;
    if (!window.confirm(`删除自定义模板「${currentTpl.name}」？已生成的排期不受影响。`)) return;
    try {
      const res = await fetch(`/api/console/content/templates/${currentTpl.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '删除失败');
      setTemplateId(presets[0]?.id ?? '');
      await loadTemplates();
      say('模板已删除');
      setNoticeTone('ok');
    } catch (e) {
      say(e instanceof Error ? e.message : '删除失败', 'err');
    }
  }

  const willCreate = preview?.summary.willCreate ?? 0;

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold text-gray-900">⚡ 一键铺 7 天（周模板）</h4>
          <p className="mt-1 text-xs leading-relaxed text-gray-500">
            选一个周模板 + 母版池，一键生成这一周全部平台条目。同一平台当天已有排期的槽位会自动跳过，不覆盖既有安排。
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isCustom && (
            <button
              type="button"
              onClick={removeTemplate}
              className="rounded-full border border-red-200 px-3 py-1.5 text-xs text-red-600"
            >
              删除该模板
            </button>
          )}
          <button
            type="button"
            onClick={openEditor}
            className="rounded-full border border-gray-200 px-3 py-1.5 text-xs text-gray-700 transition-colors hover:border-gray-900"
          >
            ＋ 新建模板
          </button>
        </div>
      </div>

      {notice && (
        <p
          className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
            noticeTone === 'err'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-gray-200 bg-gray-50 text-gray-700'
          }`}
        >
          {notice}
        </p>
      )}

      {/* 模板 + 状态 + 母版池 */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[220px_140px_minmax(0,1fr)]">
        <label className="block">
          <span className="text-xs text-gray-500">周模板</span>
          <select
            className={field}
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            disabled={templatesLoading}
          >
            {presets.length > 0 && (
              <optgroup label="内置模板">
                {presets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            )}
            {templates.length > 0 && (
              <optgroup label="我的模板">
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {currentTpl && (
            <span className="mt-1 block text-[0.65rem] text-gray-400">
              {currentTpl.slots.length} 个槽位
              {currentTpl.desc ? ` · ${currentTpl.desc}` : ''}
            </span>
          )}
        </label>

        <label className="block">
          <span className="text-xs text-gray-500">生成后状态</span>
          <select
            className={field}
            value={status}
            onChange={(e) => setStatus(e.target.value as 'draft' | 'pending_review')}
          >
            <option value="draft">草稿</option>
            <option value="pending_review">待审</option>
          </select>
        </label>

        <div>
          <span className="text-xs text-gray-500">
            母版池（已选 {picked.length}
            {picked.length > 0 ? `，按勾选顺序轮流分配到槽位` : ''}）
          </span>
          {masters.length === 0 ? (
            <p className="mt-1 rounded-lg border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-400">
              还没有母版。先到{' '}
              <Link href="/console/studio" className="text-gray-900 underline">
                内容工坊
              </Link>{' '}
              建 1-3 个母版再回来铺排。
            </p>
          ) : (
            <div className="mt-1 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-gray-100 bg-gray-50/60 p-2">
              {masters.map((m) => {
                const on = picked.includes(m.id);
                const idx = picked.indexOf(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMaster(m.id)}
                    title={m.title}
                    className={`flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-[0.68rem] transition-colors ${
                      on
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-400'
                    }`}
                  >
                    {on && <span className="lunai-num opacity-70">{idx + 1}</span>}
                    <span className="truncate">{m.title}</span>
                    {m.geoScore != null && (
                      <span className="lunai-num opacity-70">·{m.geoScore}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 操作 */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => run(true)}
          disabled={busy !== '' || !templateId}
          className="rounded-full border border-gray-900 px-5 py-2 text-sm text-gray-900 transition-colors hover:bg-gray-900 hover:text-white disabled:opacity-40"
        >
          {busy === 'preview' ? '生成预览中…' : '预览这一周'}
        </button>
        <button
          type="button"
          onClick={() => run(false)}
          disabled={busy !== '' || willCreate === 0}
          className="rounded-full bg-gray-900 px-5 py-2 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          {busy === 'create' ? '生成中…' : `确认生成 ${willCreate} 条`}
        </button>
        <span className="text-[0.65rem] text-gray-400">
          预览不写库；生成后条目状态为「{status === 'draft' ? '草稿' : '待审'}」，可在下方网格点开逐条改文案 / 改期。
        </span>
      </div>

      {/* 预览表 */}
      {preview && preview.rows.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-lg border border-gray-100">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50/60 px-3 py-2 text-xs text-gray-600">
            <span>
              预览 · {preview.template.name} · {preview.weekStart} — {preview.weekEnd} · 共{' '}
              {preview.summary.total} 槽位，将生成{' '}
              <span className="lunai-num font-semibold text-gray-900">{preview.summary.willCreate}</span> 条
              {preview.summary.willSkip > 0 && (
                <>
                  ，跳过 <span className="lunai-num">{preview.summary.willSkip}</span> 条
                </>
              )}
            </span>
          </div>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-gray-100 text-left text-[0.65rem] text-gray-400">
                  <th className="px-3 py-2 font-normal">日期</th>
                  <th className="px-3 py-2 font-normal">时间</th>
                  <th className="px-3 py-2 font-normal">平台</th>
                  <th className="px-3 py-2 font-normal">母版</th>
                  <th className="px-3 py-2 font-normal">结果</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr
                    key={r.index}
                    className={`border-b border-gray-50 last:border-0 ${
                      r.action === 'skip' ? 'text-gray-400' : 'text-gray-700'
                    }`}
                  >
                    <td className="lunai-num whitespace-nowrap px-3 py-1.5">
                      {r.date.slice(5)} {r.weekday}
                    </td>
                    <td className="lunai-num px-3 py-1.5">{r.time}</td>
                    <td className="whitespace-nowrap px-3 py-1.5">{r.platformLabel}</td>
                    <td className="max-w-[280px] truncate px-3 py-1.5">{r.masterTitle}</td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      {r.action === 'create' ? (
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[0.6rem] text-emerald-700">
                          将生成
                        </span>
                      ) : (
                        <span className="text-[0.62rem]" title={r.skipReason}>
                          跳过：{r.skipReason}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 自定义模板编辑器 */}
      {editorOpen && (
        <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-gray-800">新建自定义模板</span>
            <span className="text-[0.65rem] text-gray-400">
              已带入当前选中模板的槽位，可直接改；保存后归入「我的模板」
            </span>
          </div>
          <label className="mt-3 block max-w-sm">
            <span className="text-xs text-gray-500">模板名称</span>
            <input
              className={field}
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="如：路耐秋季 · 周一三五内容周"
            />
          </label>

          <div className="mt-3 space-y-1.5">
            {tplSlots.map((s, i) => (
              <div key={i} className="flex flex-wrap items-center gap-1.5">
                <select
                  className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs outline-none focus:border-gray-900"
                  value={s.day}
                  onChange={(e) => {
                    const next = [...tplSlots];
                    next[i] = { ...next[i], day: Number(e.target.value) };
                    setTplSlots(next);
                  }}
                >
                  {WEEKDAYS.map((w, idx) => (
                    <option key={w} value={idx + 1}>
                      {w}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs outline-none focus:border-gray-900"
                  value={s.time}
                  onChange={(e) => {
                    const next = [...tplSlots];
                    next[i] = { ...next[i], time: e.target.value };
                    setTplSlots(next);
                  }}
                />
                <select
                  className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs outline-none focus:border-gray-900"
                  value={s.platform}
                  onChange={(e) => {
                    const next = [...tplSlots];
                    next[i] = { ...next[i], platform: e.target.value };
                    setTplSlots(next);
                  }}
                >
                  {PLATFORMS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <input
                  className="flex-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs outline-none focus:border-gray-900"
                  placeholder="备注（可选）"
                  value={s.note ?? ''}
                  onChange={(e) => {
                    const next = [...tplSlots];
                    next[i] = { ...next[i], note: e.target.value };
                    setTplSlots(next);
                  }}
                />
                <button
                  type="button"
                  onClick={() => setTplSlots(tplSlots.filter((_, j) => j !== i))}
                  className="text-xs text-gray-400 hover:text-red-600"
                >
                  删除
                </button>
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                // 新槽位默认周一 12:00；若该位置平台已被占用，自动换一个没用过的平台，避免新增即重复
                const day = 1;
                const time = '12:00';
                const free = PLATFORMS.find(
                  (p) => !tplSlots.some((s) => s.day === day && s.time === time && s.platform === p.key)
                );
                setTplSlots([
                  ...tplSlots,
                  { day, time, platform: free?.key ?? 'xiaohongshu' },
                ]);
              }}
              className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-600"
            >
              ＋ 加一个槽位
            </button>
            <button
              type="button"
              onClick={saveTemplate}
              disabled={tplSaving}
              className="rounded-full bg-gray-900 px-4 py-1.5 text-xs text-white disabled:opacity-40"
            >
              {tplSaving ? '保存中…' : '保存模板'}
            </button>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-600"
            >
              取消
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
