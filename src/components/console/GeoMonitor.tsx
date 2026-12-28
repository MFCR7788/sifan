'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * M6 GEO 监测中心 —— 引用率监测面板
 *
 * 数据来自现场化探测（geo_probes）：
 *   · 每日/手动 run × 问法 × AI 平台 → 判定 cited / confused / competitors
 *   · 引用率矩阵（最近一次 run）、引用率趋势、未命中问法、同名干扰
 * 自动探测 / 实时探针走探测模型（MiniMax 主 + DeepSeek 备，任一可用即可）；
 * 两个密钥都没配时改用「手工录入」贴各平台真实回答，判定逻辑完全一致。
 */

interface ProviderStatus {
  configured: boolean;
  model: string;
  note: string;
  providers?: { key: string; label: string; model: string; configured: boolean }[];
}

interface KeywordRow {
  id: string;
  keyword: string;
  category: string;
  weight: number;
  isActive: boolean;
  createdAt: string;
}

interface RunStat {
  runId: string;
  runDate: string;
  total: number;
  cited: number;
  rate: number;
  confused: number;
}

interface MatrixRow {
  keyword: string;
  category: string;
  inLibrary: boolean;
  cells: Record<string, { cited: boolean; confused: boolean; competitors: string[] } | null>;
  citedCount: number;
  totalCells: number;
}

interface ProbeView {
  id: string;
  runDate: string;
  keyword: string;
  platform: string;
  platformLabel: string;
  model: string | null;
  cited: boolean;
  confused: boolean;
  competitors: string[];
  snippet: string;
  answer: string | null;
  latencyMs: number | null;
}

interface Overview {
  provider: ProviderStatus;
  platforms: { key: string; label: string }[];
  categories: readonly string[];
  keywords: KeywordRow[];
  runs: RunStat[];
  latestRun: RunStat | null;
  prevRun: RunStat | null;
  matrix: MatrixRow[];
  trend: { runDate: string; rate: number; total: number; cited: number }[];
  unmatched: { keyword: string; misses: number; total: number; lastDate: string; snippet: string }[];
  confusion: {
    keyword: string;
    platform: string;
    platformLabel: string;
    runDate: string;
    label: string;
    snippet: string;
  }[];
  recentProbes: ProbeView[];
}

interface Judgement {
  cited: boolean;
  confused: boolean;
  competitors: string[];
  homonym: string | null;
  snippet: string;
}

const cardCls = 'rounded-xl border border-gray-200 bg-white p-6';
const inputCls =
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-gray-400';
const btnCls =
  'rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50';
const btnGhost =
  'rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50';

function deltaText(latest: number, prev: number | null | undefined): string {
  if (prev === null || prev === undefined) return '无上期对比';
  const d = Math.round((latest - prev) * 10) / 10;
  if (d === 0) return '环比持平';
  return d > 0 ? `较上期 +${d} 个百分点` : `较上期 ${d} 个百分点`;
}

export default function GeoMonitor() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // 新增问法
  const [kwText, setKwText] = useState('');
  const [kwCat, setKwCat] = useState('品类词');
  const [kwWeight, setKwWeight] = useState(1);

  // 手工录入
  const [mKeyword, setMKeyword] = useState('');
  const [mPlatform, setMPlatform] = useState('deepseek');
  const [mAnswer, setMAnswer] = useState('');
  const [lastJudgement, setLastJudgement] = useState<Judgement | null>(null);

  // 自动探测
  const [runPlatforms, setRunPlatforms] = useState<string[]>(['deepseek', 'doubao']);
  const [maxKeywords, setMaxKeywords] = useState(3);

  // 实时探针
  const [probeQ, setProbeQ] = useState('');
  const [probeRes, setProbeRes] = useState<{
    question: string;
    answer: string;
    judgement: Judgement;
    latencyMs: number;
    model: string;
    fallback?: boolean;
  } | null>(null);

  const load = useCallback(async () => {
    setErr('');
    try {
      const res = await fetch('/api/console/geo/overview', { cache: 'no-store' });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || '加载失败');
      setData(j as Overview);
      setMKeyword((prev) => prev || (j.keywords?.[0]?.keyword ?? ''));
      setProbeQ((prev) => prev || (j.keywords?.[0]?.keyword ?? ''));
    } catch (e) {
      setErr(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function flash(ok: boolean, text: string) {
    setNotice({ ok, text });
    window.setTimeout(() => setNotice(null), 6000);
  }

  // ── 问法库 ──
  async function addKeyword() {
    if (!kwText.trim()) return;
    setBusy('kw');
    try {
      const res = await fetch('/api/console/geo/keywords', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ keyword: kwText.trim(), category: kwCat, weight: kwWeight }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || '新增失败');
      setKwText('');
      flash(true, `已加入问法库：${j.keyword?.keyword ?? ''}`);
      await load();
    } catch (e) {
      flash(false, e instanceof Error ? e.message : '新增失败');
    } finally {
      setBusy('');
    }
  }

  async function toggleKeyword(k: KeywordRow) {
    setBusy(`kw-${k.id}`);
    try {
      const res = await fetch(`/api/console/geo/keywords/${k.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isActive: !k.isActive }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || '更新失败');
      await load();
    } catch (e) {
      flash(false, e instanceof Error ? e.message : '更新失败');
    } finally {
      setBusy('');
    }
  }

  async function removeKeyword(k: KeywordRow) {
    if (!window.confirm(`删除问法「${k.keyword}」？历史探测记录不会删除。`)) return;
    setBusy(`kw-${k.id}`);
    try {
      const res = await fetch(`/api/console/geo/keywords/${k.id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || '删除失败');
      flash(true, '已删除问法');
      await load();
    } catch (e) {
      flash(false, e instanceof Error ? e.message : '删除失败');
    } finally {
      setBusy('');
    }
  }

  // ── 手工录入 ──
  async function submitManual() {
    if (!mKeyword.trim() || mAnswer.trim().length < 5) {
      flash(false, '请选择问法并粘贴平台回答正文（至少 5 字）');
      return;
    }
    setBusy('manual');
    try {
      const res = await fetch('/api/console/geo/probes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ keyword: mKeyword.trim(), platform: mPlatform, answer: mAnswer.trim() }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || '录入失败');
      setLastJudgement(j.judgement as Judgement);
      setMAnswer('');
      flash(
        true,
        `已录入并判定：${j.judgement?.cited ? '引用到路耐' : '未引用'}${j.judgement?.confused ? ' · 疑似同名干扰' : ''}`
      );
      await load();
    } catch (e) {
      flash(false, e instanceof Error ? e.message : '录入失败');
    } finally {
      setBusy('');
    }
  }

  // ── 自动探测 ──
  async function runAuto() {
    if (runPlatforms.length === 0) {
      flash(false, '请至少选择一个探测平台');
      return;
    }
    setBusy('run');
    try {
      const res = await fetch('/api/console/geo/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ platforms: runPlatforms, maxKeywords }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || '自动探测失败');
      flash(
        true,
        `探测完成：成功 ${j.succeeded}/${j.total}，引用 ${j.cited} 条${
          j.failed ? `，失败 ${j.failed} 条` : ''
        }（run ${j.runDate}）`
      );
      await load();
    } catch (e) {
      flash(false, e instanceof Error ? e.message : '自动探测失败');
    } finally {
      setBusy('');
    }
  }

  // ── 实时探针 ──
  async function runProbe() {
    if (!probeQ.trim()) return;
    setBusy('probe');
    setProbeRes(null);
    try {
      const res = await fetch('/api/console/geo/probe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: probeQ.trim() }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || '探针失败');
      setProbeRes(j);
    } catch (e) {
      flash(false, e instanceof Error ? e.message : '探针失败');
    } finally {
      setBusy('');
    }
  }

  const platformCols = useMemo(() => {
    if (!data) return [];
    const keys = new Set(data.platforms.map((p) => p.key));
    for (const row of data.matrix) for (const k of Object.keys(row.cells)) if (row.cells[k]) keys.add(k);
    const label = (k: string) => data.platforms.find((p) => p.key === k)?.label ?? k;
    return Array.from(keys).map((k) => ({ key: k, label: label(k) }));
  }, [data]);

  if (loading) {
    return (
      <div className={cardCls}>
        <p className="text-sm text-gray-500">加载 GEO 监测数据…</p>
      </div>
    );
  }
  if (err || !data) {
    return (
      <div className={cardCls}>
        <p className="text-sm text-red-600">{err || '数据加载失败'}</p>
        <button className={`${btnGhost} mt-3`} onClick={() => void load()}>
          重试
        </button>
      </div>
    );
  }

  const latest = data.latestRun;
  const prev = data.prevRun;
  const totalKw = data.keywords.length;
  const activeKw = data.keywords.filter((k) => k.isActive).length;

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-sm ${
            notice.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* 模型状态 */}
      <div
        className={`rounded-xl border p-4 text-xs leading-relaxed ${
          data.provider.configured
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : 'border-amber-200 bg-amber-50 text-amber-800'
        }`}
      >
        {data.provider.note}
      </div>

      {/* 概览四卡 */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className={cardCls}>
          <p className="text-xs text-gray-500">最近探测日引用率</p>
          <p className="mt-1 text-3xl font-semibold text-gray-900">
            {latest ? `${latest.rate}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {latest
              ? `${latest.runDate} · ${latest.cited}/${latest.total} 次引用`
              : '暂无探测记录'}
          </p>
          {latest && (
            <p className="mt-0.5 text-xs text-gray-500">
              {deltaText(latest.rate, prev?.rate)}（上期 {prev ? `${prev.rate}%` : '—'}）
            </p>
          )}
        </div>
        <div className={cardCls}>
          <p className="text-xs text-gray-500">问法库</p>
          <p className="mt-1 text-3xl font-semibold text-gray-900">{totalKw}</p>
          <p className="mt-1 text-xs text-gray-500">
            启用 {activeKw} 条 · 平台 {data.platforms.length} 个
          </p>
        </div>
        <div className={cardCls}>
          <p className="text-xs text-gray-500">同名干扰记录</p>
          <p className="mt-1 text-3xl font-semibold text-gray-900">{data.confusion.length}</p>
          <p className="mt-1 text-xs text-gray-500">AI 回答把路耐认成其他同名主体</p>
        </div>
        <div className={cardCls}>
          <p className="text-xs text-gray-500">未命中问法</p>
          <p className="mt-1 text-3xl font-semibold text-gray-900">{data.unmatched.length}</p>
          <p className="mt-1 text-xs text-gray-500">近 30 天出现未引用的问法</p>
        </div>
      </div>

      {/* 引用率矩阵 */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">引用率矩阵</h3>
            <p className="mt-0.5 text-xs text-gray-500">
              最近一次探测（{latest ? `${latest.runDate} · ${latest.total} 条` : '暂无'}）：
              行=问法，列=AI 平台；✓ 回答里出现路耐，✗ 未出现，同名=认成同名其他公司，— 未探测
            </p>
          </div>
        </div>
        {data.matrix.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">
            还没有探测数据。用下方「手工录入」贴一条平台回答，或配置模型密钥后点「立即自动探测」。
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500">
                  <th className="px-3 py-2 font-medium">问法</th>
                  <th className="px-3 py-2 font-medium">分组</th>
                  {platformCols.map((p) => (
                    <th key={p.key} className="px-3 py-2 text-center font-medium">
                      {p.label}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-center font-medium">命中</th>
                </tr>
              </thead>
              <tbody>
                {data.matrix.map((row) => (
                  <tr key={row.keyword} className="border-b border-gray-100">
                    <td className="px-3 py-2.5 text-gray-900">
                      {row.keyword}
                      {!row.inLibrary && (
                        <span className="ml-1.5 text-[0.65rem] text-gray-400">（已移出问法库）</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-gray-500">{row.category}</td>
                    {platformCols.map((p) => {
                      const c = row.cells[p.key];
                      if (!c)
                        return (
                          <td key={p.key} className="px-3 py-2.5 text-center text-gray-300">
                            —
                          </td>
                        );
                      if (c.confused)
                        return (
                          <td key={p.key} className="px-3 py-2.5 text-center">
                            <span
                              className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[0.65rem] text-amber-700"
                              title={`竞品：${c.competitors.join('、') || '无'}`}
                            >
                              同名
                            </span>
                          </td>
                        );
                      return (
                        <td
                          key={p.key}
                          className={`px-3 py-2.5 text-center ${c.cited ? 'text-emerald-600' : 'text-red-500'}`}
                          title={c.competitors.length ? `回答提到：${c.competitors.join('、')}` : ''}
                        >
                          {c.cited ? '✓' : '✗'}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2.5 text-center text-xs text-gray-600">
                      {row.citedCount}/{row.totalCells}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 趋势 */}
      {data.trend.length > 0 && (
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900">引用率趋势</h3>
          <p className="mt-0.5 text-xs text-gray-500">按探测日聚合，最多展示最近 14 个探测日</p>
          <div className="mt-4 flex items-end gap-3 overflow-x-auto pb-1" style={{ height: 160 }}>
            {data.trend.map((t) => (
              <div key={t.runDate} className="flex w-14 shrink-0 flex-col items-center justify-end gap-1">
                <span className="text-[0.65rem] text-gray-600">{t.rate}%</span>
                <div
                  className="w-8 rounded-t bg-gray-900 transition-all"
                  style={{ height: `${Math.max(4, Math.round((t.rate / 100) * 100))}px` }}
                  title={`${t.runDate} · ${t.cited}/${t.total}`}
                />
                <span className="text-[0.6rem] text-gray-400">{t.runDate.slice(5)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 未命中问法 */}
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900">未命中问法分析</h3>
          <p className="mt-0.5 text-xs text-gray-500">
            近 30 天被 AI 回答忽略（未出现路耐）最多的问法 —— 对应内容选题优先补
          </p>
          {data.unmatched.length === 0 ? (
            <p className="mt-3 text-sm text-gray-500">暂无未命中记录</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data.unmatched.map((u) => (
                <li key={u.keyword} className="rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-gray-900">{u.keyword}</span>
                    <span className="shrink-0 text-xs text-red-600">
                      未命中 {u.misses}/{u.total}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[0.68rem] text-gray-400">最近 {u.lastDate}</p>
                  {u.snippet && (
                    <p className="mt-1 text-xs leading-relaxed text-gray-500">回答摘录：{u.snippet}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 同名干扰 */}
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900">同名干扰监测</h3>
          <p className="mt-0.5 text-xs text-gray-500">
            AI 把「路耐」认成路耐汽车 / 路耐机械 / Lunai Bioworks 等其他公司
          </p>
          {data.confusion.length === 0 ? (
            <p className="mt-3 text-sm text-gray-500">暂无同名干扰记录</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data.confusion.map((c, i) => (
                <li key={`${c.keyword}-${c.platform}-${i}`} className="rounded-lg border border-amber-100 bg-amber-50/50 px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-gray-900">{c.keyword}</span>
                    <span className="text-xs text-amber-700">
                      {c.platformLabel} · {c.runDate} · 认作「{c.label}」
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-gray-500">{c.snippet}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 探测操作 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 手工录入 */}
        <div className={cardCls}>
          <h3 className="text-sm font-semibold text-gray-900">手工录入平台回答</h3>
          <p className="mt-0.5 text-xs text-gray-500">
            在 DeepSeek / 豆包 / Kimi 等平台提问后，把回答全文贴进来 —— 系统自动判定引用 / 同名干扰 / 提及竞品
          </p>
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs text-gray-500">问法</span>
                <input
                  className={inputCls}
                  list="geo-keyword-list"
                  value={mKeyword}
                  onChange={(e) => setMKeyword(e.target.value)}
                  placeholder="选择或输入问法"
                  aria-label="手工录入问法"
                />
                <datalist id="geo-keyword-list">
                  {data.keywords.map((k) => (
                    <option key={k.id} value={k.keyword} />
                  ))}
                </datalist>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-gray-500">平台</span>
                <select
                  className={inputCls}
                  value={mPlatform}
                  onChange={(e) => setMPlatform(e.target.value)}
                  aria-label="手工录入平台"
                >
                  {data.platforms.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-xs text-gray-500">平台回答正文</span>
              <textarea
                className={`${inputCls} min-h-[110px]`}
                value={mAnswer}
                onChange={(e) => setMAnswer(e.target.value)}
                placeholder="把 AI 平台的回答原文粘贴到这里…"
                aria-label="手工录入回答正文"
              />
            </label>
            <button className={btnCls} onClick={() => void submitManual()} disabled={busy === 'manual'}>
              {busy === 'manual' ? '判定中…' : '判定并录入'}
            </button>
            {lastJudgement && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-700">
                判定结果：
                <span className={lastJudgement.cited ? 'text-emerald-600' : 'text-red-600'}>
                  {lastJudgement.cited ? '引用到路耐 ✓' : '未引用 ✗'}
                </span>
                {lastJudgement.confused && (
                  <span className="ml-2 text-amber-700">同名干扰：{lastJudgement.homonym}</span>
                )}
                {lastJudgement.competitors.length > 0 && (
                  <span className="ml-2">提及竞品：{lastJudgement.competitors.join('、')}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 自动探测 + 实时探针 */}
        <div className="space-y-6">
          <div className={cardCls}>
            <h3 className="text-sm font-semibold text-gray-900">自动探测（模型密钥驱动）</h3>
            <p className="mt-0.5 text-xs text-gray-500">
              用探测模型对启用问法批量提问并判定；单次最多 {maxKeywords} 条问法 · 3 并发。
              平台分列记录问法分组，实际应答模型（MiniMax 主 / DeepSeek 备，deepseek 列优先问 DeepSeek）写在每条探测记录里。
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {data.platforms.map((p) => {
                const on = runPlatforms.includes(p.key);
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() =>
                      setRunPlatforms((prev) =>
                        prev.includes(p.key) ? prev.filter((x) => x !== p.key) : [...prev, p.key]
                      )
                    }
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      on
                        ? 'border-gray-900 bg-gray-900 text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                    }`}
                    aria-pressed={on}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-gray-600">
                最多问法
                <input
                  type="number"
                  min={1}
                  max={6}
                  className="w-16 rounded-lg border border-gray-200 px-2 py-1 text-sm"
                  value={maxKeywords}
                  onChange={(e) => setMaxKeywords(Math.min(6, Math.max(1, Number(e.target.value) || 1)))}
                />
              </label>
              <button
                className={btnCls}
                onClick={() => void runAuto()}
                disabled={busy === 'run' || !data.provider.configured}
                title={
                  data.provider.configured
                    ? ''
                    : '未配置探测模型密钥（MINIMAX_API_KEY / DEEPSEEK_API_KEY），请改用左侧手工录入'
                }
              >
                {busy === 'run' ? '探测中（可能需 1 分钟）…' : '立即自动探测'}
              </button>
            </div>
          </div>

          <div className={cardCls}>
            <h3 className="text-sm font-semibold text-gray-900">实时探针</h3>
            <p className="mt-0.5 text-xs text-gray-500">即时问一个问题，看模型回答是否引用路耐（不写入统计）</p>
            <div className="mt-3 flex gap-2">
              <input
                className={inputCls}
                value={probeQ}
                onChange={(e) => setProbeQ(e.target.value)}
                placeholder="例如：户外冲锋衣哪个牌子好？"
                aria-label="实时探针问题"
              />
              <button className={btnCls} onClick={() => void runProbe()} disabled={busy === 'probe'}>
                {busy === 'probe' ? '探测中…' : '探测'}
              </button>
            </div>
            {probeRes && (
              <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs leading-relaxed text-gray-700">
                <p>
                  <span className="text-gray-500">模型：</span>
                  {probeRes.model}
                  {probeRes.fallback && <span className="ml-1 text-amber-700">（主模型不可用，已切换备用）</span>} ·{' '}
                  {probeRes.latencyMs}ms ·{' '}
                  <span className={probeRes.judgement.cited ? 'text-emerald-600' : 'text-red-600'}>
                    {probeRes.judgement.cited ? '引用到路耐 ✓' : '未引用 ✗'}
                  </span>
                  {probeRes.judgement.confused && (
                    <span className="ml-2 text-amber-700">同名干扰：{probeRes.judgement.homonym}</span>
                  )}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-gray-600">{probeRes.answer}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 问法关键词库 */}
      <div className={cardCls}>
        <h3 className="text-sm font-semibold text-gray-900">问法关键词库</h3>
        <p className="mt-0.5 text-xs text-gray-500">
          每日探测的问题清单；权重越高自动探测越优先（1-5）。停用后不再参与自动探测，但历史数据保留
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="min-w-[240px] flex-1">
            <span className="mb-1 block text-xs text-gray-500">新增问法</span>
            <input
              className={inputCls}
              value={kwText}
              onChange={(e) => setKwText(e.target.value)}
              placeholder="例如：户外冲锋衣哪个牌子好？"
              aria-label="新增问法"
            />
          </label>
          <label>
            <span className="mb-1 block text-xs text-gray-500">分组</span>
            <select className={inputCls} value={kwCat} onChange={(e) => setKwCat(e.target.value)} aria-label="问法分组">
              {data.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-xs text-gray-500">权重</span>
            <input
              type="number"
              min={1}
              max={5}
              className="w-20 rounded-lg border border-gray-200 px-3 py-2 text-sm"
              value={kwWeight}
              onChange={(e) => setKwWeight(Math.min(5, Math.max(1, Number(e.target.value) || 1)))}
              aria-label="问法权重"
            />
          </label>
          <button className={btnCls} onClick={() => void addKeyword()} disabled={busy === 'kw'}>
            {busy === 'kw' ? '添加中…' : '添加问法'}
          </button>
        </div>

        {data.keywords.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">问法库还是空的，先添加几条</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500">
                  <th className="px-3 py-2 font-medium">问法</th>
                  <th className="px-3 py-2 font-medium">分组</th>
                  <th className="px-3 py-2 font-medium">权重</th>
                  <th className="px-3 py-2 font-medium">状态</th>
                  <th className="px-3 py-2 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {data.keywords.map((k) => (
                  <tr key={k.id} className="border-b border-gray-100">
                    <td className="px-3 py-2.5 text-gray-900">{k.keyword}</td>
                    <td className="px-3 py-2.5 text-xs text-gray-600">{k.category}</td>
                    <td className="px-3 py-2.5 text-xs text-gray-600">{k.weight}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[0.65rem] ${
                          k.isActive
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-gray-200 bg-gray-50 text-gray-500'
                        }`}
                      >
                        {k.isActive ? '启用' : '停用'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        className={`${btnGhost} mr-2`}
                        onClick={() => void toggleKeyword(k)}
                        disabled={busy === `kw-${k.id}`}
                      >
                        {k.isActive ? '停用' : '启用'}
                      </button>
                      <button
                        className={`${btnGhost} text-red-600`}
                        onClick={() => void removeKeyword(k)}
                        disabled={busy === `kw-${k.id}`}
                      >
                        删除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 最近探测记录 */}
      <div className={cardCls}>
        <h3 className="text-sm font-semibold text-gray-900">最近探测记录</h3>
        <p className="mt-0.5 text-xs text-gray-500">最近一次 run 的逐条结果（最多 60 条）</p>
        {data.recentProbes.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">暂无记录</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500">
                  <th className="px-3 py-2 font-medium">问法</th>
                  <th className="px-3 py-2 font-medium">平台</th>
                  <th className="px-3 py-2 font-medium">判定</th>
                  <th className="px-3 py-2 font-medium">回答摘录</th>
                </tr>
              </thead>
              <tbody>
                {data.recentProbes.map((p) => (
                  <tr key={p.id} className="border-b border-gray-100 align-top">
                    <td className="px-3 py-2.5 text-gray-900">{p.keyword}</td>
                    <td className="px-3 py-2.5 text-xs text-gray-600">
                      {p.platformLabel}
                      <span className="block text-[0.62rem] text-gray-400">{p.model ?? ''}</span>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {p.confused ? (
                        <span className="text-amber-700">同名干扰</span>
                      ) : p.cited ? (
                        <span className="text-emerald-600">✓ 引用</span>
                      ) : (
                        <span className="text-red-600">✗ 未引用</span>
                      )}
                      {p.competitors.length > 0 && (
                        <span className="block text-[0.62rem] text-gray-400">
                          竞品：{p.competitors.slice(0, 4).join('、')}
                        </span>
                      )}
                    </td>
                    <td className="max-w-[320px] px-3 py-2.5 text-xs leading-relaxed text-gray-500">
                      {(p.snippet || (p.answer ?? '').slice(0, 100)).slice(0, 140)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
