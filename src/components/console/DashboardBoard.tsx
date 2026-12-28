'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { platformLabel } from '@/lib/console/platforms';
import type { DashboardSummary } from '@/lib/console/stats-repo';

/**
 * M5 · 数据看板
 *
 * 全部来自 GET /api/console/stats 一次聚合：
 *   今日状态 → 本周完成率 → 7 天柱状 → 分平台 → GEO → 存量与最近发布。
 * 不引图表库：柱状用 div 高度画，数字用 lunai-num 等宽字体。
 */

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

export default function DashboardBoard() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/console/stats', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '加载失败');
      setData(json as DashboardSummary);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-sm text-gray-500">
        加载看板数据…
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        加载失败：{error}
        <button
          type="button"
          onClick={load}
          className="ml-3 rounded-full border border-red-300 px-3 py-1 text-xs"
        >
          重试
        </button>
      </div>
    );
  }
  if (!data) return null;

  const maxDay = Math.max(1, ...data.days.map((d) => Math.max(d.planned, d.published)));
  const maxPlatform = Math.max(1, ...data.platforms.map((p) => p.weekPlanned));

  return (
    <div className="space-y-6">
      {/* 今日状态 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">今日运营状态</h3>
            <p className="mt-1 text-xs text-gray-500">
              {data.today}（北京时间）· 数据生成于 {fmtTime(data.generatedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            className="rounded-full border border-gray-200 px-4 py-2 text-sm text-gray-700 transition-colors hover:border-gray-900"
          >
            刷新
          </button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-gray-100 pt-5 md:grid-cols-5">
          {[
            { k: '今日计划', v: data.todayStats.planned },
            { k: '今日已发布', v: data.todayStats.published },
            { k: '今日待发布', v: data.todayStats.pending },
            { k: '今日失败', v: data.todayStats.failed, danger: data.todayStats.failed > 0 },
            { k: '已过时未发', v: data.todayStats.overdue, danger: data.todayStats.overdue > 0 },
          ].map((s) => (
            <div key={s.k} className="rounded-lg border border-gray-100 bg-gray-50/60 px-4 py-3">
              <p className="text-xs text-gray-500">{s.k}</p>
              <p className={`lunai-num mt-1 text-2xl ${s.danger ? 'text-red-600' : 'text-gray-900'}`}>
                {s.v}
              </p>
            </div>
          ))}
        </div>
        {data.failedItems.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {data.failedItems.map((f) => (
              <li
                key={f.id}
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800"
              >
                <span className="mr-1.5 rounded border border-red-300 bg-white px-1.5 py-0.5 text-[0.6rem]">
                  发布失败
                </span>
                {fmtTime(f.plannedAt)} · {platformLabel(f.platform)} · {f.title ?? '未命名'}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* 本周完成率 + 7 天柱状 */}
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h4 className="text-base font-semibold text-gray-900">本周排期进度</h4>
          <p className="mt-1 text-xs text-gray-500">
            {data.weekStart} — {data.weekEnd} · 计划 {data.weekStats.planned} 条 · 已发{' '}
            {data.weekStats.published} 条
          </p>
          <div className="mt-4 flex items-end gap-3">
            <span className="lunai-num text-4xl text-gray-900">{data.weekStats.completionRate}%</span>
            <span className="pb-1 text-xs text-gray-500">完成率（已发布 / 本周计划）</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full bg-gray-900 transition-all"
              style={{ width: `${Math.min(100, data.weekStats.completionRate)}%` }}
            />
          </div>

          <div className="mt-6 flex h-36 items-end gap-2 border-b border-gray-100 pb-0">
            {data.days.map((d) => (
              <div key={d.date} className="flex flex-1 flex-col items-center justify-end gap-1">
                <div className="flex w-full items-end justify-center gap-1" style={{ height: 88 }}>
                  <div
                    title={`计划 ${d.planned}`}
                    className="w-3 rounded-t bg-gray-300"
                    style={{ height: `${Math.max(2, (d.planned / maxDay) * 84)}px` }}
                  />
                  <div
                    title={`已发布 ${d.published}`}
                    className="w-3 rounded-t bg-gray-900"
                    style={{ height: `${Math.max(2, (d.published / maxDay) * 84)}px` }}
                  />
                </div>
                <span className={`text-[0.6rem] ${d.isToday ? 'font-semibold text-gray-900' : 'text-gray-400'}`}>
                  {d.label}
                </span>
                <span className="lunai-num text-[0.6rem] text-gray-400">{d.date.slice(8)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 flex items-center gap-4 text-[0.65rem] text-gray-400">
            <span className="flex items-center gap-1">
              <i className="inline-block h-2 w-2 rounded-sm bg-gray-300" /> 计划
            </span>
            <span className="flex items-center gap-1">
              <i className="inline-block h-2 w-2 rounded-sm bg-gray-900" /> 已发布
            </span>
          </p>
        </section>

        {/* 分平台 */}
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h4 className="text-base font-semibold text-gray-900">分平台（本周）</h4>
          <p className="mt-1 text-xs text-gray-500">本周计划 / 已发布条数，按计划数排序</p>
          {data.weekStats.planned === 0 ? (
            <p className="mt-6 rounded-lg border border-dashed border-gray-200 px-4 py-8 text-center text-xs text-gray-400">
              本周还没有排期。去
              <Link href="/console/studio" className="mx-1 underline hover:text-gray-700">
                内容工坊
              </Link>
              铺几个平台。
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {[...data.platforms]
                .sort((a, b) => b.weekPlanned - a.weekPlanned)
                .map((p) => (
                  <li key={p.platform} className="flex items-center gap-3">
                    <span className="w-16 shrink-0 text-xs text-gray-700">{p.label}</span>
                    <div className="flex h-4 flex-1 items-center gap-1">
                      <div
                        className="h-2 rounded-full bg-gray-300"
                        style={{ width: `${(p.weekPlanned / maxPlatform) * 100}%` }}
                      />
                      {p.weekPublished > 0 && (
                        <span className="lunai-num text-[0.62rem] text-gray-400">
                          {p.weekPublished}/{p.weekPlanned}
                        </span>
                      )}
                    </div>
                    <span className="lunai-num w-6 text-right text-xs text-gray-700">{p.weekPlanned}</span>
                  </li>
                ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* GEO */}
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h4 className="text-base font-semibold text-gray-900">内容 GEO 质量</h4>
          <div className="mt-4 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-gray-500">母版平均分</span>
              <span className="lunai-num text-2xl text-gray-900">
                {data.geo.masterAvg ?? '—'}
                <span className="ml-1 text-xs text-gray-400">/ 已测 {data.geo.masterChecked}</span>
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-gray-500">平台条目平均分</span>
              <span className="lunai-num text-2xl text-gray-900">
                {data.geo.entryAvg ?? '—'}
                <span className="ml-1 text-xs text-gray-400">/ 已测 {data.geo.entryChecked}</span>
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-gray-500">低于 75 分（不合格）</span>
              <span className={`lunai-num text-2xl ${data.geo.below75 > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                {data.geo.below75}
              </span>
            </div>
          </div>
          <Link
            href="/console/geo"
            className="mt-5 inline-block text-xs text-gray-500 underline hover:text-gray-800"
          >
            去 GEO 监测做官网体检 →
          </Link>
        </section>

        {/* 存量 */}
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h4 className="text-base font-semibold text-gray-900">中台存量</h4>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            {[
              ['母版', data.totals.masters],
              ['平台条目', data.totals.entries],
              ['素材', data.totals.assets],
              ['周主题', data.totals.topics],
              ['平台账号', data.totals.accounts],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2.5">
                <dt className="text-xs text-gray-500">{k}</dt>
                <dd className="lunai-num mt-0.5 text-xl text-gray-900">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* 最近发布 */}
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h4 className="text-base font-semibold text-gray-900">最近发布</h4>
          {data.recentPublished.length === 0 ? (
            <p className="mt-6 rounded-lg border border-dashed border-gray-200 px-4 py-8 text-center text-xs text-gray-400">
              还没有已发布的条目
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {data.recentPublished.map((r) => (
                <li key={r.id} className="rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2">
                  <p className="text-xs text-gray-500">
                    {fmtTime(r.publishedAt)} · {platformLabel(r.platform)}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-gray-800">{r.title ?? '未命名'}</p>
                  {r.publishedUrl && (
                    <a
                      href={r.publishedUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 block truncate text-[0.62rem] text-gray-400 underline hover:text-gray-700"
                    >
                      {r.publishedUrl}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* M11 流量与转化 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="text-base font-semibold text-gray-900">流量与转化（近 {data.traffic.days} 天）</h4>
            <p className="mt-1 text-xs text-gray-500">
              来自 M11 数据导入的每日平台指标
              {data.traffic.latestDate ? ` · 数据截至 ${data.traffic.latestDate}` : ''}
            </p>
          </div>
          <Link
            href="/console/import"
            className="rounded-full border border-gray-200 px-4 py-1.5 text-xs text-gray-700 transition-colors hover:border-gray-900"
          >
            去导入数据 →
          </Link>
        </div>

        {!data.traffic.hasData ? (
          <p className="mt-5 rounded-lg border border-dashed border-gray-200 px-4 py-8 text-center text-xs text-gray-400">
            还没有导入任何指标数据。到
            <Link href="/console/import" className="mx-1 underline hover:text-gray-700">
              数据导入
            </Link>
            粘贴各平台后台导出的每日数据（曝光 / 播放 / 互动 / 订单 / 营收），这里就会出现流量与转化。
          </p>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-gray-100 pt-5 md:grid-cols-4">
              {[
                { k: '曝光', v: data.traffic.totals.impressions.toLocaleString() },
                { k: '播放 / 阅读', v: data.traffic.totals.views.toLocaleString() },
                {
                  k: '互动（赞评转藏）',
                  v: (
                    data.traffic.totals.likes +
                    data.traffic.totals.comments +
                    data.traffic.totals.shares +
                    data.traffic.totals.saves
                  ).toLocaleString(),
                },
                { k: '涨粉', v: data.traffic.totals.followers.toLocaleString() },
                { k: '线索', v: data.traffic.totals.leads.toLocaleString() },
                { k: '订单', v: data.traffic.totals.orders.toLocaleString() },
                { k: '核销', v: data.traffic.totals.redemptions.toLocaleString() },
                { k: '营收（元）', v: `¥${data.traffic.totals.revenue.toLocaleString()}` },
              ].map((s) => (
                <div key={s.k} className="rounded-lg border border-gray-100 bg-gray-50/60 px-4 py-3">
                  <p className="text-xs text-gray-500">{s.k}</p>
                  <p className="lunai-num mt-1 text-xl text-gray-900">{s.v}</p>
                </div>
              ))}
            </div>

            {/* 分平台 */}
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-[0.65rem] text-gray-400">
                    <th className="py-2 pr-3 font-normal">平台</th>
                    <th className="py-2 pr-3 text-right font-normal">播放 / 阅读</th>
                    <th className="py-2 pr-3 text-right font-normal">线索</th>
                    <th className="py-2 pr-3 text-right font-normal">订单</th>
                    <th className="py-2 text-right font-normal">营收（元）</th>
                  </tr>
                </thead>
                <tbody>
                  {data.traffic.byPlatform.map((p) => (
                    <tr key={p.platform} className="border-b border-gray-50 last:border-0">
                      <td className="py-2 pr-3 text-gray-800">{p.label}</td>
                      <td className="lunai-num py-2 pr-3 text-right text-gray-700">{p.views.toLocaleString()}</td>
                      <td className="lunai-num py-2 pr-3 text-right text-gray-700">{p.leads.toLocaleString()}</td>
                      <td className="lunai-num py-2 pr-3 text-right text-gray-700">{p.orders.toLocaleString()}</td>
                      <td className="lunai-num py-2 text-right text-gray-700">¥{p.revenue.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 逐日 */}
            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {data.traffic.daily.map((d) => {
                const maxViews = Math.max(1, ...data.traffic.daily.map((x) => x.views));
                return (
                  <div key={d.date} className="rounded-md border border-gray-100 bg-gray-50/40 px-1.5 py-2 text-center">
                    <div className="mx-auto flex h-10 items-end justify-center">
                      <div
                        className="w-4 rounded-t bg-gray-800"
                        title={`播放 ${d.views}`}
                        style={{ height: `${Math.max(2, (d.views / maxViews) * 38)}px` }}
                      />
                    </div>
                    <p className="lunai-num mt-1 text-[0.6rem] text-gray-500">{d.date.slice(5)}</p>
                    <p className="lunai-num text-[0.62rem] text-gray-800">{d.views.toLocaleString()}</p>
                    {d.revenue > 0 && (
                      <p className="lunai-num text-[0.56rem] text-gray-400">¥{d.revenue}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
