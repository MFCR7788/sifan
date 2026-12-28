'use client';

import { useCallback, useEffect, useState } from 'react';
import { platformLabel } from '@/lib/console/platforms';
import {
  ENTRY_STATUS_META,
  nextActions,
  type EntryStatus,
} from '@/lib/console/content-status';
import type { CheckResult } from '@/lib/geo/checklist';

/**
 * 内容条目编辑面板（M1 周视图 & M2 内容工坊共用）
 *
 * 能力：
 *   - 改文案：标题 / 正文 / 标签
 *   - 改期：plannedAt（按北京时间解释，空 = 清空计划时间）
 *   - 推进状态：只渲染 nextActions(status) 里的合法动作，避免点了才 409
 *   - 单条 GEO 巡检（有独立正文时扫条目，否则回退扫母版拼文）
 *
 * 所有写操作都走 PATCH /api/console/content/entries/:id，成功后回调 onChanged。
 */

interface EntryDetail {
  id: string;
  platform: string;
  status: EntryStatus;
  title: string | null;
  body: string | null;
  hashtags: string[] | null;
  plannedAt: string | null;
  publishedUrl: string | null;
  geoScore: number | null;
  masterId: string | null;
}

interface EntryPanelProps {
  entryId: string;
  onChanged?: () => void;
  onClose?: () => void;
}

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

const FIELD =
  'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-gray-900';

export default function EntryPanel({ entryId, onChanged, onClose }: EntryPanelProps) {
  const [entry, setEntry] = useState<EntryDetail | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [planned, setPlanned] = useState('');
  const [publishedUrl, setPublishedUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [geo, setGeo] = useState<{
    score: number;
    pass: number;
    warn: number;
    fail: number;
    source: 'entry' | 'master';
    results: CheckResult[];
  } | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setNotice('');
      setGeo(null);
    }
    try {
      const res = await fetch(`/api/console/content/entries/${entryId}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '加载条目失败');
      const e: EntryDetail = json.entry;
      setEntry(e);
      setTitle(e.title ?? '');
      setBody(e.body ?? '');
      setHashtags((e.hashtags ?? []).map((h) => `#${h}`).join(' '));
      setPlanned(isoToLocal(e.plannedAt));
      setPublishedUrl(e.publishedUrl ?? '');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '加载条目失败');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [entryId]);

  useEffect(() => {
    load();
  }, [load]);

  function parseHashtags(s: string): string[] {
    return s
      .split(/[\s,，]+/)
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
  }

  async function patch(payload: Record<string, unknown>, okMsg: string) {
    setBusy('save');
    setNotice('');
    try {
      const res = await fetch(`/api/console/content/entries/${entryId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '保存失败');
      await load(true);
      setNotice(okMsg);
      onChanged?.();
      return true;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '保存失败');
      return false;
    } finally {
      setBusy('');
    }
  }

  async function saveFields() {
    await patch(
      {
        title: title.trim(),
        body,
        hashtags: parseHashtags(hashtags),
        plannedAt: localToIso(planned),
        publishedUrl: publishedUrl.trim() || null,
      },
      '已保存条目修改'
    );
  }

  async function advance(to: EntryStatus, label: string) {
    const ok = await patch({ status: to }, `已执行：${label}`);
    if (ok && to === 'published') setNotice('已标记为已发布，并自动写入发布时间');
  }

  async function runGeo() {
    setBusy('geo');
    setNotice('');
    try {
      const res = await fetch(`/api/console/content/entries/${entryId}/geo`, {
        method: 'POST',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '巡检失败');
      setGeo(json);
      onChanged?.();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '巡检失败');
    } finally {
      setBusy('');
    }
  }

  async function removeEntry() {
    if (!window.confirm('确认删除这条平台条目？此操作不可恢复。')) return;
    setBusy('del');
    setNotice('');
    try {
      const res = await fetch(`/api/console/content/entries/${entryId}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '删除失败');
      onChanged?.();
      onClose?.();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '删除失败');
    } finally {
      setBusy('');
    }
  }

  if (loading && !entry) {
    return <p className="text-xs text-gray-400">加载条目详情…</p>;
  }
  if (!entry) {
    return (
      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
        {notice || '条目不存在'}
      </p>
    );
  }

  const status = entry.status;
  const meta = ENTRY_STATUS_META[status] ?? ENTRY_STATUS_META.draft;
  const actions = nextActions(status);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-gray-800">
            {platformLabel(entry.platform)}
            <span
              className={`ml-2 rounded border px-1.5 py-0.5 text-[0.6rem] ${meta.className}`}
            >
              {meta.label}
            </span>
            {entry.geoScore != null && (
              <span className="lunai-num ml-2 text-xs text-gray-500">
                GEO {entry.geoScore}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={removeEntry}
            disabled={busy === 'del'}
            className="rounded-full border border-red-200 px-3 py-1 text-xs text-red-600 disabled:opacity-40"
          >
            删除条目
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-600"
            >
              关闭
            </button>
          )}
        </div>
      </div>

      {notice && (
        <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700">
          {notice}
        </p>
      )}

      {/* 状态推进 */}
      <div className="rounded-lg border border-gray-100 bg-gray-50/60 p-3">
        <p className="text-xs text-gray-500">推进状态（按状态机只给合法下一步）</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {actions.length === 0 && (
            <span className="text-xs text-gray-400">已是终态，无后续动作</span>
          )}
          {actions.map((a) => (
            <button
              key={a.to}
              type="button"
              onClick={() => advance(a.to, a.label)}
              disabled={busy === 'save'}
              className={`rounded-full border px-3 py-1.5 text-xs transition-colors disabled:opacity-40 ${
                a.to === 'cancelled' || a.to === 'failed'
                  ? 'border-red-200 text-red-600 hover:bg-red-50'
                  : 'border-gray-900 text-gray-900 hover:bg-gray-900 hover:text-white'
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {/* 文案字段 */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="block md:col-span-2">
          <span className="text-xs text-gray-500">标题</span>
          <input
            className={FIELD}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="条目标题（留空则沿用母版标题）"
          />
        </label>
        <label className="block">
          <span className="text-xs text-gray-500">计划时间（北京时间，清空 = 不定时）</span>
          <input
            type="datetime-local"
            className={FIELD}
            value={planned}
            onChange={(e) => setPlanned(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-xs text-gray-500">发布链接（发布后回填）</span>
          <input
            className={FIELD}
            value={publishedUrl}
            onChange={(e) => setPublishedUrl(e.target.value)}
            placeholder="https://…"
          />
        </label>
        <label className="block md:col-span-2">
          <span className="text-xs text-gray-500">标签（空格分隔，可带 #）</span>
          <input
            className={FIELD}
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            placeholder="#路耐户外 #冲锋衣"
          />
        </label>
        <label className="block md:col-span-2">
          <span className="text-xs text-gray-500">正文（平台稿正文）</span>
          <textarea
            className={`${FIELD} min-h-[140px] font-mono text-xs`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="留空则巡检时回退用母版拼文"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={saveFields}
          disabled={busy === 'save'}
          className="rounded-full bg-gray-900 px-5 py-2 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          {busy === 'save' ? '保存中…' : '保存修改'}
        </button>
        <button
          type="button"
          onClick={runGeo}
          disabled={busy === 'geo'}
          className="rounded-full border border-gray-900 px-4 py-2 text-sm text-gray-900 transition-colors hover:bg-gray-900 hover:text-white disabled:opacity-40"
        >
          {busy === 'geo' ? '巡检中…' : '巡检本条 GEO'}
        </button>
        {geo && (
          <span className="text-xs text-gray-600">
            {geo.score} 分 · 通过 {geo.pass} / 待修 {geo.warn} / 不通过 {geo.fail}
            <span className="ml-1 text-gray-400">
              （扫描来源：{geo.source === 'entry' ? '条目正文' : '母版拼文'}）
            </span>
          </span>
        )}
      </div>

      {geo && (
        <ul className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
          {geo.results.map((c) => (
            <li
              key={c.id}
              className={`rounded-lg border px-3 py-2 text-[0.68rem] leading-relaxed ${
                c.status === 'pass'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : c.status === 'warn'
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <span className="font-medium">{c.name}</span>
              <span className="ml-2 opacity-70">{c.evidence}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
