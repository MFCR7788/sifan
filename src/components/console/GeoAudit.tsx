'use client';

import { Fragment, useState } from 'react';
import { CHECKLIST, type CheckResult } from '@/lib/geo/checklist';

/**
 * M6 · GEO 监测中心 —— 巡检看板
 *
 * 这一版做的是 M6-2（引用率矩阵）的前置能力：**官网页面体检**。
 * 判定引擎由 geo_check.py 移植为 TS（src/lib/geo/checklist.ts），
 * 官网 HTML 先经 src/lib/geo/html.ts 归一化为 Markdown 结构再评分。
 *
 * 待接（下一轮）：
 *   M6-1 每日自动探测（需定时任务 + AI 平台凭据）
 *   M6-3 趋势追踪（需历史表）
 *   M6-4 未命中问法分析
 */

/** 官网关键页面清单 */
const SITE_PAGES = [
  { path: '/', label: '品牌首页' },
  { path: '/about', label: '关于路耐' },
  { path: '/solution', label: '运营模式' },
  { path: '/products', label: '产品库' },
  { path: '/products/xingye-10000-waterproof-jacket', label: '星野冲锋衣' },
  { path: '/products/lingyun-down-jacket', label: '凌云鹅绒服' },
  { path: '/products/junior-school-uniform', label: '校园校服' },
  { path: '/products/fengxing-softshell', label: '风行软壳' },
  { path: '/stores', label: '门店网络' },
  { path: '/franchise', label: '加盟合作' },
  { path: '/qualifications', label: '资质背书' },
  { path: '/contact', label: '联系我们' },
  { path: '/content', label: '品牌内容' },
  { path: '/resources', label: '资源中心' },
  { path: '/business-school', label: '商学院' },
];

const GRADE_META = {
  excellent: { label: '优秀', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  good: { label: '良好', className: 'border-amber-200 bg-amber-50 text-amber-700' },
  poor: { label: '不合格', className: 'border-red-200 bg-red-50 text-red-700' },
} as const;

const STATUS_META = {
  pass: { label: '通过', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  warn: { label: '待修', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  fail: { label: '不通过', className: 'bg-red-50 text-red-700 border-red-200' },
} as const;

interface PageResult {
  path: string;
  label: string;
  score: number;
  grade: 'excellent' | 'good' | 'poor';
  pass: number;
  warn: number;
  fail: number;
  results: CheckResult[];
  error?: string;
}

export default function GeoAudit() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<PageResult[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [progress, setProgress] = useState('');

  /** 批量巡检官网页面 */
  async function runAudit() {
    setRunning(true);
    setResults([]);
    setActive(null);

    const collected: PageResult[] = [];

    for (let i = 0; i < SITE_PAGES.length; i++) {
      const p = SITE_PAGES[i];
      setProgress(`扫描中 ${i + 1}/${SITE_PAGES.length} · ${p.label}`);

      try {
        const res = await fetch('/api/geo/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: p.path }),
        });
        const data = await res.json();
        collected.push({
          path: p.path,
          label: p.label,
          score: data.score ?? 0,
          grade: data.grade ?? 'poor',
          pass: data.pass ?? 0,
          warn: data.warn ?? 0,
          fail: data.fail ?? 0,
          results: data.results ?? [],
          error: res.ok ? undefined : data.error,
        });
      } catch {
        collected.push({
          path: p.path,
          label: p.label,
          score: 0,
          grade: 'poor',
          pass: 0,
          warn: 0,
          fail: 0,
          results: [],
          error: '请求失败',
        });
      }

      setResults([...collected]);
    }

    setRunning(false);
    setProgress('');
  }

  const avg =
    results.length > 0
      ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length)
      : 0;
  const failCount = results.filter((r) => r.fail > 0).length;

  return (
    <div className="space-y-6">
      {/* 操作条 */}
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-gray-900">
              官网页面 GEO 体检
            </h3>
            <p className="mt-1.5 text-sm text-gray-600">
              按 GEO 8 项 Checklist 扫描 {SITE_PAGES.length} 个官网关键页面，
              判定逻辑与 2026-10 的 geo_check.py 一致（HTML 先归一化为 Markdown 结构再判）。
            </p>
          </div>
          <button
            type="button"
            onClick={runAudit}
            disabled={running}
            className="rounded-full bg-gray-900 px-6 py-3 text-sm font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-40"
          >
            {running ? '扫描中…' : '开始体检'}
          </button>
        </div>
        {running && (
          <p className="mt-4 border-t border-gray-100 pt-4 text-xs text-gray-500">
            {progress}
          </p>
        )}
      </div>

      {results.length > 0 && (
        <>
          {/* 总览 */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { k: '平均分', v: String(avg), tone: avg >= 90 ? 'text-emerald-600' : avg >= 75 ? 'text-amber-600' : 'text-red-600' },
              { k: '已扫页面', v: `${results.length}` },
              { k: '有 fail 项', v: `${failCount}`, tone: failCount > 0 ? 'text-red-600' : 'text-emerald-600' },
              { k: '优秀页面', v: `${results.filter((r) => r.grade === 'excellent').length}` },
            ].map((s) => (
              <div key={s.k} className="rounded-xl border border-gray-200 bg-white p-5">
                <p className="text-xs tracking-wide text-gray-500">{s.k}</p>
                <p className={`lunai-num mt-2 text-3xl ${s.tone ?? 'text-gray-900'}`}>
                  {s.v}
                </p>
              </div>
            ))}
          </div>

          {/* 页面矩阵 */}
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-left">
                  <th className="px-4 py-3 font-medium text-gray-600">页面</th>
                  <th className="px-4 py-3 font-medium text-gray-600">路径</th>
                  <th className="px-4 py-3 font-medium text-gray-600">综合分</th>
                  <th className="px-4 py-3 font-medium text-gray-600">评级</th>
                  <th className="px-4 py-3 font-medium text-gray-600">
                    通过 / 待修 / 不通过
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.map((r, i) => {
                  const g = GRADE_META[r.grade];
                  const isActive = active === i;
                  return (
                    <Fragment key={r.path}>
                      <tr
                        onClick={() => setActive(isActive ? null : i)}
                        className="cursor-pointer border-b border-gray-100 transition-colors hover:bg-gray-50"
                      >
                        <td className="px-4 py-3 text-gray-900">{r.label}</td>
                        <td className="px-4 py-3">
                          <code className="text-xs text-gray-500">{r.path}</code>
                        </td>
                        <td className="px-4 py-3">
                          <span className="lunai-num text-base text-gray-900">
                            {r.score}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full border px-2.5 py-1 text-[0.65rem] ${g.className}`}
                          >
                            {g.label}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="lunai-num text-xs text-gray-600">
                            {r.pass} / {r.warn} / {r.fail}
                          </span>
                        </td>
                      </tr>
                      {isActive && (
                        <tr key={`${r.path}-detail`}>
                          <td colSpan={5} className="bg-gray-50 px-4 py-4">
                            {r.error ? (
                              <p className="text-sm text-red-600">{r.error}</p>
                            ) : (
                              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                                {r.results.map((c) => {
                                  const s = STATUS_META[c.status];
                                  return (
                                    <div
                                      key={c.id}
                                      className="rounded-lg border border-gray-200 bg-white px-4 py-3"
                                    >
                                      <div className="flex items-center justify-between gap-3">
                                        <span className="text-sm font-medium text-gray-900">
                                          {c.name}
                                        </span>
                                        <span
                                          className={`rounded-full border px-2 py-0.5 text-[0.62rem] ${s.className}`}
                                        >
                                          {s.label}
                                        </span>
                                      </div>
                                      <p className="mt-1.5 text-xs leading-relaxed text-gray-500">
                                        {c.evidence}
                                      </p>
                                      {c.fix && (
                                        <p className="mt-1.5 text-xs leading-relaxed text-amber-700">
                                          → {c.fix}
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Checklist 说明 */}
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <h4 className="text-sm font-semibold text-gray-900">GEO 8 项 Checklist</h4>
        <p className="mt-1.5 text-xs text-gray-500">
          综合分 = (通过 × 1.0 + 待修 × 0.5) ÷ 8 × 100 ·
          ≥90 优秀可直接发布 · 75-89 良好修完后发布 · &lt;75 不合格
        </p>
        <ul className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2">
          {CHECKLIST.map((c) => (
            <li
              key={c.id}
              className="rounded-lg border border-gray-100 bg-gray-50/60 px-4 py-2.5"
            >
              <span className="lunai-num mr-2 text-xs text-gray-400">
                {c.id.slice(0, 2)}
              </span>
              <span className="text-sm text-gray-700">{c.name}</span>
              <p className="mt-0.5 pl-6 text-xs text-gray-500">{c.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
