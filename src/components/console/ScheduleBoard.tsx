'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PLATFORMS, platformLabel } from '@/lib/console/platforms';
import {
  ENTRY_STATUS_META,
  type EntryStatus,
} from '@/lib/console/content-status';
import type { WeekView } from '@/lib/console/content-repo';
import { EVENT_TYPE_CLASS, type CalendarEvent } from '@/lib/console/calendar-events';
import EntryPanel from './EntryPanel';
import BatchSchedulePanel from './BatchSchedulePanel';

/**
 * M1 · 内容排期（周视图）
 *
 * 7 天 × 9 平台网格，单元格 = 该天该平台已排的内容条目。
 * 数据一次来自 GET /api/console/content/week?start=YYYY-MM-DD。
 *
 * 交互边界（这一版刻意不做的事）：
 *   - 不做拖拽改期：改期涉及冲突检测与状态回退，先把「看」做对，
 *     改期走条目详情里的时间输入（EntryPanel → PATCH plannedAt）。
 *   - 不在格子里直接改状态：状态机要按 ENTRY_TRANSITIONS 流转，
 *     在详情面板里做，避免格子误触跳步。
 */

interface Props {
  initialStart?: string;
}

function fmtTime(iso: string | null): string {
  if (!iso) return '未定时';
  const d = new Date(iso);
  const sh = new Date(d.getTime() + 8 * 3600_000);
  return `${String(sh.getUTCHours()).padStart(2, '0')}:${String(sh.getUTCMinutes()).padStart(2, '0')}`;
}

export default function ScheduleBoard({ initialStart }: Props) {
  const [start, setStart] = useState<string | undefined>(initialStart);
  const [data, setData] = useState<WeekView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [cloneBusy, setCloneBusy] = useState(false);
  const [cloneMsg, setCloneMsg] = useState('');

  const load = useCallback(async (s?: string) => {
    setLoading(true);
    setError('');
    try {
      const q = s ? `?start=${s}` : '';
      const res = await fetch(`/api/console/content/week${q}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '加载失败');
      setData(json as WeekView);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(start);
  }, [start, load]);

  // M1-7 节假日与营销节点（按当前周区间拉取）
  useEffect(() => {
    if (!data) return;
    let alive = true;
    fetch(`/api/console/content/calendar?from=${data.weekStart}&to=${data.weekEnd}`, {
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (alive && j?.events) setEvents(j.events as CalendarEvent[]);
      })
      .catch(() => {
        /* 日历加载失败不影响排期主流程 */
      });
    return () => {
      alive = false;
    };
  }, [data]);

  const eventsByDate = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    events.forEach((e) => {
      const arr = m.get(e.date) ?? [];
      arr.push(e);
      m.set(e.date, arr);
    });
    return m;
  }, [events]);

  async function cloneToNextWeek(entryId: string, targetWeekStart: string) {
    setCloneBusy(true);
    setCloneMsg('');
    try {
      const res = await fetch(`/api/console/content/entries/${entryId}/clone`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ weekStart: targetWeekStart }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || '克隆失败');
      setCloneMsg(`已克隆到 ${targetWeekStart} 这一周（草稿）`);
      await load(start);
    } catch (e) {
      setCloneMsg(e instanceof Error ? `克隆失败：${e.message}` : '克隆失败');
    } finally {
      setCloneBusy(false);
    }
  }

  const entryMap = useMemo(() => {
    const m = new Map<string, WeekView['entries'][number]>();
    data?.entries.forEach((e) => m.set(e.id, e));
    return m;
  }, [data]);

  const active = activeId ? entryMap.get(activeId) ?? null : null;
  const conflicts = data?.stats.conflicts ?? [];
  const overdueIds = useMemo(() => {
    const s = new Set<string>();
    conflicts.forEach((c) => {
      if (c.type === 'overdue') c.entryIds.forEach((id) => s.add(id));
    });
    return s;
  }, [conflicts]);

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-sm text-gray-500">
        加载周排期中…
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        加载失败：{error}
        <button
          type="button"
          onClick={() => load(start)}
          className="ml-3 rounded-full border border-red-300 px-3 py-1 text-xs"
        >
          重试
        </button>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* 周导航 + 主题 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-baseline gap-3">
              <h3 className="text-lg font-semibold text-gray-900">
                {data.weekStart} — {data.weekEnd}
              </h3>
              {data.days.some((d) => d.isToday) && (
                <span className="rounded-full border border-gray-900 px-2.5 py-0.5 text-[0.62rem] text-gray-900">
                  本周
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm text-gray-600">
              {data.topic ? (
                <>
                  <span className="text-gray-400">本周主题 · </span>
                  <span className="font-medium text-gray-900">{data.topic.title}</span>
                  {data.topic.angle && (
                    <span className="text-gray-500"> — {data.topic.angle}</span>
                  )}
                </>
              ) : (
                <span className="text-gray-400">本周还没有设定主题</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStart(data.nav.prev)}
              className="rounded-full border border-gray-200 px-4 py-2 text-sm text-gray-700 transition-colors hover:border-gray-900"
            >
              ← 上一周
            </button>
            <button
              type="button"
              onClick={() => {
                setStart(undefined);
                load(undefined);
              }}
              className="rounded-full border border-gray-200 px-4 py-2 text-sm text-gray-700 transition-colors hover:border-gray-900"
            >
              本周
            </button>
            <button
              type="button"
              onClick={() => setStart(data.nav.next)}
              className="rounded-full border border-gray-200 px-4 py-2 text-sm text-gray-700 transition-colors hover:border-gray-900"
            >
              下一周 →
            </button>
          </div>
        </div>

        {/* 指标 + 冲突 */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-gray-100 pt-5 md:grid-cols-4">
          {[
            { k: '本周条目', v: data.stats.total },
            {
              k: '已发布',
              v: data.stats.byStatus.published ?? 0,
            },
            {
              k: '待发布',
              v:
                (data.stats.byStatus.approved ?? 0) +
                (data.stats.byStatus.pending_review ?? 0),
            },
            { k: '冲突', v: conflicts.length, danger: conflicts.length > 0 },
          ].map((s) => (
            <div key={s.k} className="rounded-lg border border-gray-100 bg-gray-50/60 px-4 py-3">
              <p className="text-xs text-gray-500">{s.k}</p>
              <p
                className={`lunai-num mt-1 text-2xl ${
                  s.danger ? 'text-red-600' : 'text-gray-900'
                }`}
              >
                {s.v}
              </p>
            </div>
          ))}
        </div>

        {conflicts.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {conflicts.map((c, i) => (
              <li
                key={`${c.type}-${c.date}-${c.platform}-${i}`}
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800"
              >
                <span className="mr-1.5 rounded border border-amber-300 bg-white px-1.5 py-0.5 text-[0.6rem]">
                  {c.type === 'same_slot' ? '同槽冲突' : '已过计划时间'}
                </span>
                {c.message}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* M1-3 一键铺 7 天 */}
      <BatchSchedulePanel weekStart={data.weekStart} onCreated={() => load(start)} />

      {/* 7 天 × 平台 网格 */}
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-[92px] border-b border-r border-gray-200 bg-white px-3 py-3 text-left text-xs font-medium text-gray-500">
                  平台
                </th>
                {data.days.map((d) => (
                  <th
                    key={d.date}
                    className={`border-b border-gray-200 px-3 py-2.5 text-left align-top ${
                      d.isToday ? 'bg-gray-900/[0.03]' : ''
                    }`}
                  >
                    <span className="block text-xs text-gray-500">{d.label}</span>
                    <span
                      className={`lunai-num block text-sm ${
                        d.isToday ? 'font-semibold text-gray-900' : 'text-gray-700'
                      }`}
                    >
                      {d.date.slice(5)}
                    </span>
                    {(eventsByDate.get(d.date) ?? []).map((ev) => (
                      <span
                        key={ev.name}
                        title={ev.tip || ev.name}
                        className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[0.56rem] leading-tight ${EVENT_TYPE_CLASS[ev.type]}`}
                      >
                        {ev.name}
                      </span>
                    ))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PLATFORMS.map((p) => (
                <tr key={p.key} className="border-b border-gray-100 last:border-0">
                  <th className="sticky left-0 z-10 border-r border-gray-100 bg-white px-3 py-2.5 text-left align-top">
                    <span className="mr-1.5 text-sm">{p.icon}</span>
                    <span className="text-sm font-medium text-gray-800">{p.label}</span>
                  </th>
                  {data.days.map((d) => {
                    const ids = data.grid[d.date]?.[p.key] ?? [];
                    return (
                      <td
                        key={`${p.key}-${d.date}`}
                        className={`align-top px-2 py-2 ${
                          ids.length > 1 ? 'bg-amber-50/40' : d.isToday ? 'bg-gray-900/[0.02]' : ''
                        }`}
                      >
                        <div className="flex flex-col gap-1.5">
                          {ids.map((id) => {
                            const e = entryMap.get(id);
                            if (!e) return null;
                            const meta =
                              ENTRY_STATUS_META[e.status as EntryStatus] ??
                              ENTRY_STATUS_META.draft;
                            const isOverdue = overdueIds.has(e.id);
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => setActiveId(id)}
                                className={`w-full rounded-md border px-2 py-1.5 text-left transition-colors hover:border-gray-900 ${
                                  isOverdue ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-gray-50'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="lunai-num text-[0.62rem] text-gray-500">
                                    {fmtTime(e.plannedAt)}
                                  </span>
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[0.58rem] leading-none ${meta.className}`}
                                  >
                                    {meta.label}
                                  </span>
                                </div>
                                <p className="mt-1 line-clamp-2 text-[0.68rem] leading-snug text-gray-700">
                                  {e.title ?? e.masterTitle ?? '未命名'}
                                </p>
                              </button>
                            );
                          })}
                          {ids.length === 0 && (
                            <span className="block py-1 text-center text-[0.6rem] text-gray-300">
                              ·
                            </span>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-[0.68rem] text-gray-500">
          <span>
            单元格内为已排内容条目，点击查看详情；同平台同一小时排 ≥2 条会标黄并计入冲突。
          </span>
          <Link
            href="/console/studio"
            className="rounded-full bg-gray-900 px-4 py-1.5 text-[0.7rem] text-white transition-opacity hover:opacity-85"
          >
            去内容工坊新建 →
          </Link>
        </div>
      </section>

      {/* 条目详情抽屉 */}
      {active && (
        <section className="rounded-xl border border-gray-900/10 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-gray-500">
                {platformLabel(active.platform)} · {fmtTime(active.plannedAt)} ·{' '}
                {active.plannedAt ? active.plannedAt.slice(0, 10) : ''}
              </p>
              <h4 className="mt-1 text-base font-semibold text-gray-900">
                {active.title ?? active.masterTitle ?? '未命名'}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setActiveId(null)}
              className="shrink-0 rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-600"
            >
              关闭
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => cloneToNextWeek(active.id, data.nav.next)}
              disabled={cloneBusy}
              className="rounded-full border border-gray-300 px-3 py-1 text-xs text-gray-700 transition-colors hover:border-gray-900 disabled:opacity-50"
              title="沿用本条目的周内星期与时间，复制到下一周（草稿状态）"
            >
              {cloneBusy ? '克隆中…' : `克隆到下周（${data.nav.next.slice(5)} 起）`}
            </button>
            {cloneMsg && <span className="text-xs text-gray-500">{cloneMsg}</span>}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            {[
              ['状态', ENTRY_STATUS_META[active.status as EntryStatus]?.label ?? active.status],
              ['GEO 分', active.geoScore != null ? String(active.geoScore) : '未巡检'],
              ['母版', active.masterTitle ?? '—'],
              ['发布链接', active.publishedUrl ?? '—'],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2">
                <dt className="text-xs text-gray-500">{k}</dt>
                <dd className="mt-0.5 text-sm text-gray-800">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 border-t border-gray-100 pt-5">
            <EntryPanel key={active.id} entryId={active.id} onChanged={() => load(start)} />
          </div>
        </section>
      )}
    </div>
  );
}
