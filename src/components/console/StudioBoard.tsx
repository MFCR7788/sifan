'use client';

import { useCallback, useEffect, useState } from 'react';
import { PLATFORMS, platformLabel } from '@/lib/console/platforms';
import {
  ENTRY_STATUS_META,
  MASTER_STATUS_META,
  type EntryStatus,
  type MasterStatus,
} from '@/lib/console/content-status';
import { CHECKLIST, type CheckResult } from '@/lib/geo/checklist';
import EntryPanel from './EntryPanel';

/**
 * M2 · 内容工坊
 *
 * 这一版交付一条完整链路：
 *   写母版（结构化字段）→ 实时 GEO 巡检（8 项）→ 一次铺到 N 个平台 → 落进排期
 *
 * 刻意不做的事：
 *   - 平台适配引擎（M2-2）不走 LLM：平台规格在 platforms.ts 里，字数上限只做提示，
 *     不自动改写文案 —— 自动改写会把母版的可验证参数改丢，GEO 分反而下降。
 *   - 素材拖拽（M2-7）等 M3 素材库；这里 mediaIds 留空。
 */

interface MasterListItem {
  id: string;
  title: string;
  hook: string | null;
  status: string;
  geoScore: number | null;
  productSku: string | null;
  entryCount: number;
  createdAt: string;
}

interface MasterDetail {
  id: string;
  title: string;
  hook: string | null;
  keyData: { label: string; value: string }[] | null;
  scenarios: string[] | null;
  faqs: { q: string; a: string }[] | null;
  brandAnchors: string[] | null;
  body: string | null;
  productSku: string | null;
  status: string;
  geoScore: number | null;
  geoCheckedAt: string | null;
}

interface EntryItem {
  id: string;
  platform: string;
  status: string;
  plannedAt: string | null;
  title: string | null;
  geoScore: number | null;
}

interface GeoResult {
  score: number;
  grade: 'excellent' | 'good' | 'poor';
  pass: number;
  warn: number;
  fail: number;
  results: CheckResult[];
}

const GRADE_CLASS: Record<GeoResult['grade'], string> = {
  excellent: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  good: 'border-amber-200 bg-amber-50 text-amber-700',
  poor: 'border-red-200 bg-red-50 text-red-700',
};
const GRADE_LABEL: Record<GeoResult['grade'], string> = {
  excellent: '优秀',
  good: '良好',
  poor: '不合格',
};
const STATUS_CLASS: Record<CheckResult['status'], string> = {
  pass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warn: 'bg-amber-50 text-amber-700 border-amber-200',
  fail: 'bg-red-50 text-red-700 border-red-200',
};
const STATUS_LABEL: Record<CheckResult['status'], string> = {
  pass: '通过',
  warn: '待修',
  fail: '不通过',
};

/** datetime-local 值（YYYY-MM-DDTHH:mm）→ ISO（按上海时区解释） */
function localToIso(v: string): string | null {
  if (!v) return null;
  const d = new Date(`${v}:00+08:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function isoToLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  return d.toISOString().slice(0, 16);
}

const EMPTY_DRAFT = {
  title: '',
  hook: '',
  productSku: '',
  status: 'draft' as MasterStatus,
  keyData: [{ label: '', value: '' }],
  scenarios: '',
  faqs: [{ q: '', a: '' }],
  brandAnchors: '',
  body: '',
};

export default function StudioBoard() {
  const [list, setList] = useState<MasterListItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listErr, setListErr] = useState('');
  const [q, setQ] = useState('');

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ ...EMPTY_DRAFT });
  const [entries, setEntries] = useState<EntryItem[]>([]);
  const [openEntryId, setOpenEntryId] = useState<string | null>(null);
  const [geo, setGeo] = useState<GeoResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const [picked, setPicked] = useState<string[]>(['xiaohongshu', 'wechat_mp']);
  const [planAt, setPlanAt] = useState('');
  const [busy, setBusy] = useState('');

  const fetchList = useCallback(async (kw?: string) => {
    setLoadingList(true);
    setListErr('');
    try {
      const qs = kw ? `?q=${encodeURIComponent(kw)}` : '';
      const res = await fetch(`/api/console/content/masters${qs}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '加载失败');
      setList(json.items ?? []);
    } catch (e) {
      setListErr(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const openMaster = useCallback(async (id: string) => {
    setNotice('');
    setGeo(null);
    setOpenEntryId(null);
    setCurrentId(id);
    try {
      const res = await fetch(`/api/console/content/masters/${id}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '加载详情失败');
      const m: MasterDetail = json.master;
      setDraft({
        title: m.title ?? '',
        hook: m.hook ?? '',
        productSku: m.productSku ?? '',
        status: (m.status as MasterStatus) ?? 'draft',
        keyData:
          m.keyData && m.keyData.length ? m.keyData : [{ label: '', value: '' }],
        scenarios: (m.scenarios ?? []).join('、'),
        faqs: m.faqs && m.faqs.length ? m.faqs : [{ q: '', a: '' }],
        brandAnchors: (m.brandAnchors ?? []).join('、'),
        body: m.body ?? '',
      });
      setEntries(json.entries ?? []);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '加载详情失败');
    }
  }, []);

  /** 仅刷新当前母版名下的平台条目（不重置 GEO 结果与提示） */
  const reloadEntries = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/console/content/masters/${id}`, { cache: 'no-store' });
        const json = await res.json();
        if (res.ok) {
          setEntries(json.entries ?? []);
          await fetchList(q);
        }
      } catch {
        /* 条目变更后的刷新失败不阻塞主流程，下次打开母版会重取 */
      }
    },
    [fetchList, q]
  );

  function newMaster() {
    setCurrentId(null);
    setDraft({ ...EMPTY_DRAFT, keyData: [{ label: '', value: '' }], faqs: [{ q: '', a: '' }] });
    setEntries([]);
    setOpenEntryId(null);
    setGeo(null);
    setNotice('新建母版：填完点「保存母版」');
  }

  function buildPayload() {
    return {
      title: draft.title,
      hook: draft.hook,
      productSku: draft.productSku || null,
      status: draft.status,
      keyData: draft.keyData.filter((k) => k.label.trim() || k.value.trim()),
      scenarios: draft.scenarios
        .split(/[、,，\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
      faqs: draft.faqs.filter((f) => f.q.trim() || f.a.trim()),
      brandAnchors: draft.brandAnchors
        .split(/[、,，\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
      body: draft.body,
    };
  }

  async function save() {
    if (!draft.title.trim()) {
      setNotice('标题必填');
      return;
    }
    setSaving(true);
    setNotice('');
    try {
      const payload = buildPayload();
      const res = await fetch(
        currentId ? `/api/console/content/masters/${currentId}` : '/api/console/content/masters',
        {
          method: currentId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '保存失败');
      setNotice('已保存');
      if (!currentId && json.master?.id) {
        await openMaster(json.master.id);
      }
      await fetchList(q);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function runGeo() {
    if (!currentId) {
      setNotice('先保存母版再巡检');
      return;
    }
    setBusy('geo');
    setNotice('');
    try {
      const res = await fetch(`/api/console/content/masters/${currentId}/geo`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '巡检失败');
      setGeo(json as GeoResult);
      await fetchList(q);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '巡检失败');
    } finally {
      setBusy('');
    }
  }

  async function fanOut() {
    if (!currentId) {
      setNotice('先保存母版再铺平台');
      return;
    }
    if (picked.length === 0) {
      setNotice('至少选 1 个平台');
      return;
    }
    setBusy('fanout');
    setNotice('');
    try {
      const res = await fetch('/api/console/content/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          masterId: currentId,
          platforms: picked,
          plannedAt: localToIso(planAt),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '铺平台失败');
      setNotice(`已铺 ${json.count} 个平台：${picked.map(platformLabel).join('、')}`);
      await openMaster(currentId);
      await fetchList(q);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '铺平台失败');
    } finally {
      setBusy('');
    }
  }

  async function removeMaster() {
    if (!currentId) return;
    if (!window.confirm('删除母版会同时删除它名下所有平台条目，确认删除？')) return;
    try {
      const res = await fetch(`/api/console/content/masters/${currentId}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '删除失败');
      setNotice(`已删除母版（连同 ${json.deletedEntries} 条平台条目）`);
      setCurrentId(null);
      setDraft({ ...EMPTY_DRAFT, keyData: [{ label: '', value: '' }], faqs: [{ q: '', a: '' }] });
      setEntries([]);
      setGeo(null);
      await fetchList(q);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '删除失败');
    }
  }

  const field =
    'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-gray-900';

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
      {/* 左：母版列表 */}
      <aside className="space-y-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchList(q)}
              placeholder="搜标题 / 钩子"
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900"
            />
            <button
              type="button"
              onClick={() => fetchList(q)}
              className="shrink-0 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600"
            >
              搜
            </button>
          </div>
          <button
            type="button"
            onClick={newMaster}
            className="mt-3 w-full rounded-lg bg-gray-900 px-4 py-2 text-sm text-white transition-opacity hover:opacity-85"
          >
            + 新建母版
          </button>
        </div>

        <div className="space-y-2">
          {loadingList && <p className="text-xs text-gray-400">加载中…</p>}
          {listErr && <p className="text-xs text-red-600">{listErr}</p>}
          {!loadingList && list.length === 0 && (
            <p className="rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-xs text-gray-400">
              还没有母版，点上方「新建母版」开始
            </p>
          )}
          {list.map((m) => {
            const active = m.id === currentId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => openMaster(m.id)}
                className={`w-full rounded-xl border px-3.5 py-3 text-left transition-colors ${
                  active
                    ? 'border-gray-900 bg-gray-900/[0.03]'
                    : 'border-gray-200 bg-white hover:border-gray-400'
                }`}
              >
                <p className="line-clamp-2 text-sm font-medium text-gray-900">{m.title}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.6rem]">
                  <span
                    className={`rounded border px-1.5 py-0.5 ${
                      MASTER_STATUS_META[(m.status as MasterStatus) ?? 'draft']?.className ?? ''
                    }`}
                  >
                    {MASTER_STATUS_META[(m.status as MasterStatus) ?? 'draft']?.label ?? m.status}
                  </span>
                  <span className="rounded border border-gray-200 px-1.5 py-0.5 text-gray-500">
                    {m.entryCount} 平台
                  </span>
                  {m.geoScore != null && (
                    <span
                      className={`lunai-num rounded border px-1.5 py-0.5 ${
                        m.geoScore >= 90
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : m.geoScore >= 75
                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                            : 'border-red-200 bg-red-50 text-red-700'
                      }`}
                    >
                      GEO {m.geoScore}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* 右：编辑器 */}
      <div className="space-y-6">
        {notice && (
          <p className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-xs text-gray-700">
            {notice}
          </p>
        )}

        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-base font-semibold text-gray-900">
              {currentId ? '编辑母版' : '新建母版'}
            </h4>
            <div className="flex items-center gap-2">
              {currentId && (
                <button
                  type="button"
                  onClick={removeMaster}
                  className="rounded-full border border-red-200 px-4 py-1.5 text-xs text-red-600"
                >
                  删除
                </button>
              )}
              <button
                type="button"
                onClick={save}
                disabled={saving}
                className="rounded-full bg-gray-900 px-5 py-2 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-40"
              >
                {saving ? '保存中…' : '保存母版'}
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block md:col-span-2">
              <span className="text-xs text-gray-500">标题</span>
              <input
                className={field}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="例：星野冲锋衣怎么选？滨江店实测 10000mm 防水"
              />
            </label>
            <label className="block md:col-span-2">
              <span className="text-xs text-gray-500">核心钩子（首段直答，≤80 中文字）</span>
              <textarea
                className={`${field} min-h-[64px]`}
                value={draft.hook}
                onChange={(e) => setDraft({ ...draft, hook: e.target.value })}
                placeholder="路耐星野冲锋衣 10000mm 静水压、90% 白鸭绒 95g 充绒，-5℃ 至 15℃ 通勤可穿。"
              />
              <span className="mt-1 block text-[0.68rem] text-gray-400">
                当前 {(draft.hook.match(/[一-龥]/g) || []).length} 个中文字
              </span>
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">关联 SKU（可选）</span>
              <input
                className={field}
                value={draft.productSku}
                onChange={(e) => setDraft({ ...draft, productSku: e.target.value })}
                placeholder="LUNAI-OUT-JKT-XINGYE"
              />
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">状态</span>
              <select
                className={field}
                value={draft.status}
                onChange={(e) =>
                  setDraft({ ...draft, status: e.target.value as MasterStatus })
                }
              >
                {(['draft', 'ready', 'archived'] as MasterStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {MASTER_STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* 关键数据 */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500">关键数据（可验证参数，3-5 条）</span>
              <button
                type="button"
                onClick={() =>
                  setDraft({ ...draft, keyData: [...draft.keyData, { label: '', value: '' }] })
                }
                className="text-xs text-gray-500 hover:text-gray-900"
              >
                + 加一条
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {draft.keyData.map((k, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    className="w-32 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900"
                    placeholder="如 防水"
                    value={k.label}
                    onChange={(e) => {
                      const next = [...draft.keyData];
                      next[i] = { ...next[i], label: e.target.value };
                      setDraft({ ...draft, keyData: next });
                    }}
                  />
                  <input
                    className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900"
                    placeholder="如 10000mm 静水压"
                    value={k.value}
                    onChange={(e) => {
                      const next = [...draft.keyData];
                      next[i] = { ...next[i], value: e.target.value };
                      setDraft({ ...draft, keyData: next });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        keyData: draft.keyData.filter((_, j) => j !== i),
                      })
                    }
                    className="text-xs text-gray-400 hover:text-red-600"
                  >
                    删除
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 场景 / 锚点 */}
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block">
              <span className="text-xs text-gray-500">使用场景（顿号分隔，3-5 个）</span>
              <input
                className={field}
                value={draft.scenarios}
                onChange={(e) => setDraft({ ...draft, scenarios: e.target.value })}
                placeholder="地铁通勤、周末徒步、城市骑行"
              />
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">品牌锚点（必带词，顿号分隔）</span>
              <input
                className={field}
                value={draft.brandAnchors}
                onChange={(e) => setDraft({ ...draft, brandAnchors: e.target.value })}
                placeholder="路耐户外、星野系列、杭州滨江门店"
              />
            </label>
          </div>

          {/* FAQ */}
          <div className="mt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500">FAQ（≥3 条决策疑虑）</span>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, faqs: [...draft.faqs, { q: '', a: '' }] })}
                className="text-xs text-gray-500 hover:text-gray-900"
              >
                + 加一条
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {draft.faqs.map((f, i) => (
                <div key={i} className="rounded-lg border border-gray-100 bg-gray-50/60 p-2.5">
                  <div className="flex items-center gap-2">
                    <span className="lunai-num text-xs text-gray-400">Q{i + 1}</span>
                    <input
                      className="flex-1 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-gray-900"
                      placeholder="用户会怎么问？"
                      value={f.q}
                      onChange={(e) => {
                        const next = [...draft.faqs];
                        next[i] = { ...next[i], q: e.target.value };
                        setDraft({ ...draft, faqs: next });
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({ ...draft, faqs: draft.faqs.filter((_, j) => j !== i) })
                      }
                      className="text-xs text-gray-400 hover:text-red-600"
                    >
                      删除
                    </button>
                  </div>
                  <textarea
                    className="mt-2 w-full rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-gray-900"
                    placeholder="直答，带上可验证数据"
                    rows={2}
                    value={f.a}
                    onChange={(e) => {
                      const next = [...draft.faqs];
                      next[i] = { ...next[i], a: e.target.value };
                      setDraft({ ...draft, faqs: next });
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 正文 */}
          <label className="mt-5 block">
            <span className="text-xs text-gray-500">正文（Markdown，支持 ## 标题）</span>
            <textarea
              className={`${field} min-h-[160px] font-mono text-xs`}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              placeholder="## 为什么 210g/m² 的面料克重刚好&#10;&#10;实测 210g/m² 面料兼顾防风与透气。"
            />
          </label>
        </section>

        {/* GEO 巡检 */}
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-base font-semibold text-gray-900">GEO 实时巡检</h4>
              <p className="mt-1 text-xs text-gray-500">
                8 项 Checklist，逻辑与 /console/geo 官网体检同一套引擎。
              </p>
            </div>
            <button
              type="button"
              onClick={runGeo}
              disabled={busy === 'geo' || !currentId}
              className="rounded-full border border-gray-900 px-5 py-2 text-sm text-gray-900 transition-colors hover:bg-gray-900 hover:text-white disabled:opacity-40"
            >
              {busy === 'geo' ? '巡检中…' : '跑一次巡检'}
            </button>
          </div>

          {geo && (
            <>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <span
                  className={`lunai-num rounded-lg border px-3 py-1.5 text-2xl ${GRADE_CLASS[geo.grade]}`}
                >
                  {geo.score}
                </span>
                <span className="text-sm text-gray-600">
                  {GRADE_LABEL[geo.grade]} · 通过 {geo.pass} / 待修 {geo.warn} / 不通过 {geo.fail}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2">
                {geo.results.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm text-gray-800">{c.name}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[0.6rem] ${STATUS_CLASS[c.status]}`}
                      >
                        {STATUS_LABEL[c.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-[0.68rem] leading-relaxed text-gray-500">{c.evidence}</p>
                    {c.fix && (
                      <p className="mt-1 text-[0.68rem] leading-relaxed text-amber-700">→ {c.fix}</p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
          {!geo && (
            <ul className="mt-4 grid grid-cols-1 gap-1.5 md:grid-cols-2">
              {CHECKLIST.map((c) => (
                <li key={c.id} className="flex gap-2 text-[0.7rem] text-gray-400">
                  <span className="lunai-num">{c.id.slice(0, 2)}</span>
                  <span>{c.name}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 铺平台 */}
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h4 className="text-base font-semibold text-gray-900">铺到平台</h4>
          <p className="mt-1 text-xs text-gray-500">
            一个母版一次生成多个平台的条目，统一计划时间；生成后点下方任意条目可单独改期、改文案、推进状态。
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {PLATFORMS.map((p) => {
              const on = picked.includes(p.key);
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() =>
                    setPicked((prev) =>
                      prev.includes(p.key) ? prev.filter((x) => x !== p.key) : [...prev, p.key]
                    )
                  }
                  className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                    on
                      ? 'border-gray-900 bg-gray-900 text-white'
                      : 'border-gray-200 text-gray-600 hover:border-gray-400'
                  }`}
                >
                  <span className="mr-1">{p.icon}</span>
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-xs text-gray-500">统一计划时间（北京时间）</span>
              <input
                type="datetime-local"
                className={field}
                value={planAt}
                onChange={(e) => setPlanAt(e.target.value)}
              />
            </label>
            <button
              type="button"
              onClick={fanOut}
              disabled={busy === 'fanout' || !currentId}
              className="rounded-full bg-gray-900 px-5 py-2.5 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-40"
            >
              {busy === 'fanout' ? '生成中…' : `生成 ${picked.length} 个平台条目`}
            </button>
          </div>

          {entries.length > 0 && (
            <div className="mt-5 border-t border-gray-100 pt-4">
              <p className="text-xs text-gray-500">
                已生成平台条目（{entries.length}）· 点任意条目改文案 / 改期 / 推进状态
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                {entries.map((e) => {
                  const open = openEntryId === e.id;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setOpenEntryId(open ? null : e.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                        open
                          ? 'border-gray-900 bg-gray-900/[0.03]'
                          : 'border-gray-100 bg-gray-50/60 hover:border-gray-400'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-gray-800">
                          {platformLabel(e.platform)}
                          <span className="ml-2 text-[0.65rem] text-gray-400">
                            {e.plannedAt ? isoToLocal(e.plannedAt).replace('T', ' ') : '未定时'}
                          </span>
                        </p>
                        <p className="truncate text-[0.65rem] text-gray-400">
                          {e.title ?? '（继承母版标题）'}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {e.geoScore != null && (
                          <span className="lunai-num text-[0.65rem] text-gray-500">
                            GEO {e.geoScore}
                          </span>
                        )}
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[0.58rem] ${
                            ENTRY_STATUS_META[(e.status as EntryStatus) ?? 'draft']?.className ?? ''
                          }`}
                        >
                          {ENTRY_STATUS_META[(e.status as EntryStatus) ?? 'draft']?.label ??
                            e.status}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {openEntryId && (
                <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4">
                  <EntryPanel
                    key={openEntryId}
                    entryId={openEntryId}
                    onChanged={() => currentId && reloadEntries(currentId)}
                    onClose={() => setOpenEntryId(null)}
                  />
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
