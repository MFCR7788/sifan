'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

/**
 * M12 · AI 员工审核台
 *
 * 三块：
 *   1. 顶部四个指标（待审数 / 今日提交 / GEO 均分 / 事实越界数）
 *   2. 待审队列卡片（选题理由 → 母版结构 → 各平台适配稿 → 通过/驳回）
 *   3. 每日日报列表（AI 员工每天干了什么、哪些没提交、为什么）
 *
 * 交互约定：
 *   - 「通过并落库」= 写 content_masters + content_entries + 排期，AI 不发布，发布仍走 M4；
 *   - 「驳回」需要填理由（可选），理由会留在待审项里，便于回看 AI 的系统性偏差；
 *   - 事实越界（factIssues 非空）会在卡片上标红 —— 那是「AI 编了事实源里没有的数字」，
 *     必须人工判断后才能通过。
 */

interface ReviewEntry {
  platform: string;
  label: string;
  title: string;
  body: string;
  hashtags: string[];
  plannedAt: string;
  warnings: string[];
}

interface ReviewMaster {
  title: string;
  hook: string;
  keyData: { label: string; value: string }[];
  scenarios: string[];
  faqs: { q: string; a: string }[];
  brandAnchors: string[];
  body: string;
  productSku: string | null;
}

interface ReviewPayload {
  master: ReviewMaster;
  entries: ReviewEntry[];
  model: string;
  factCard: string;
  warnings: string[];
}

interface ReviewItem {
  id: string;
  runDate: string;
  sourceType: string;
  sourceRef: string | null;
  sourceNote: string | null;
  title: string;
  payload: ReviewPayload | null;
  geoScore: number | null;
  geoDetail: { results?: { id: string; name: string; status: string; fix: string }[] } | null;
  factIssues: string[] | null;
  status: string;
  reviewNote: string | null;
  appliedRefs?: { masterId: string; entryIds: string[] } | null;
  createdAt: string;
}

interface DailyReport {
  id: string;
  reportDate: string;
  summary: string | null;
  metrics: Record<string, number> | null;
  detail: { details?: { title: string; ok: boolean; error?: string; geoScore: number | null }[] } | null;
  createdAt: string;
}

const SOURCE_LABEL: Record<string, { text: string; cls: string }> = {
  geo_miss: { text: 'GEO 未命中问法', cls: 'border-amber-200 bg-amber-50 text-amber-700' },
  geo_audit: { text: '官网弱内容页', cls: 'border-sky-200 bg-sky-50 text-sky-700' },
  product: { text: '产品轮换', cls: 'border-gray-200 bg-gray-50 text-gray-600' },
};

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: '待审', cls: 'border-amber-200 bg-amber-50 text-amber-700' },
  approved: { text: '已通过', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  rejected: { text: '已驳回', cls: 'border-red-200 bg-red-50 text-red-700' },
  applied: { text: '已落库', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
};

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const s = new Date(d.getTime() + 8 * 3600_000);
  const mm = String(s.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(s.getUTCDate()).padStart(2, '0');
  const hh = String(s.getUTCHours()).padStart(2, '0');
  const mi = String(s.getUTCMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function scoreClass(score: number | null): string {
  if (score === null) return 'border-gray-200 bg-gray-50 text-gray-500';
  if (score >= 90) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (score >= 75) return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-red-200 bg-red-50 text-red-700';
}

export default function AiReviewBoard() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  /** 每条待审项独立的错误提示：写在卡片里，不放页面顶部（顶部提示在卡片下方时看不见，等于没反应） */
  const [rowErr, setRowErr] = useState<Record<string, string>>({});
  const [note, setNote] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/console/ai/review', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '加载失败');
      setItems(json.items ?? []);
      setReports(json.reports ?? []);
      setPending(json.pending ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(id: string, action: 'approve' | 'reject' | 'reopen' | 'rewrite') {
    if (action === 'approve') {
      const target = items.find((i) => i.id === id);
      const issues = target?.factIssues?.length ?? 0;
      const msg =
        issues > 0
          ? `该稿有 ${issues} 处事实越界或命名不合规（AI 写了事实源之外的数字，或用了已废弃的产品名）。仍要通过并落库吗？`
          : '确认通过并落库？落库后会写入正式内容库与排期。';
      if (!window.confirm(msg)) return;
    }
    setBusy(id + action);
    setError('');
    setRowErr((s) => ({ ...s, [id]: '' }));
    try {
      const res = await fetch(`/api/console/ai/review/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note: note[id] ?? '' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || json.message || `操作失败（HTTP ${res.status}）`);
      await load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '操作失败';
      setRowErr((s) => ({ ...s, [id]: msg }));
      setError(msg);
    } finally {
      setBusy('');
    }
  }

  if (loading && items.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-sm text-gray-500">
        加载 AI 员工待审队列…
      </div>
    );
  }

  const today = items.filter((i) => i.status === 'pending');
  const geoScores = today.map((i) => i.geoScore).filter((n): n is number => n !== null);
  const geoAvg = geoScores.length
    ? Math.round(geoScores.reduce((a, b) => a + b, 0) / geoScores.length)
    : 0;
  const factIssues = items.reduce((n, i) => n + (i.factIssues?.length ?? 0), 0);

  return (
    <div className="space-y-6">
      {/* 指标 */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { k: '待审条数', v: String(pending) },
          { k: '今日提交', v: String(items.filter((i) => i.runDate === items[0]?.runDate).length) },
          { k: 'GEO 巡检均分', v: geoAvg ? String(geoAvg) : '—' },
          { k: '事实/命名异常', v: String(factIssues) },
        ].map((s) => (
          <div key={s.k} className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-xs tracking-wide text-gray-500">{s.k}</p>
            <p className="lunai-num mt-1.5 text-2xl font-semibold text-gray-900">{s.v}</p>
          </div>
        ))}
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button
            type="button"
            onClick={load}
            className="ml-3 rounded-full border border-red-300 px-3 py-1 text-xs"
          >
            刷新列表
          </button>
        </div>
      )}

      {/* 待审队列 */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-base font-semibold text-gray-900">待审队列</h3>
          <p className="text-xs text-gray-500">
            AI 只产出，不发布。点「通过并落库」后，平台条目直接进入 M4 发布闸门的待审队列，
            在闸门点一次「审核通过」即可排进发布流程。
          </p>
        </div>

        {items.length === 0 && (
          <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
            还没有 AI 产出。AI 员工由服务器定时任务每天运行一次，产出后在这里等你审。
          </div>
        )}

        {items.map((item) => {
          const src = SOURCE_LABEL[item.sourceType] ?? {
            text: item.sourceType,
            cls: 'border-gray-200 bg-gray-50 text-gray-600',
          };
          const st = STATUS_LABEL[item.status] ?? {
            text: item.status,
            cls: 'border-gray-200 bg-gray-50 text-gray-600',
          };
          const m = item.payload?.master;
          const open = expanded[item.id] ?? false;
          const issues = item.factIssues ?? [];
          return (
            <article key={item.id} className="rounded-xl border border-gray-200 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs ${src.cls}`}>
                      {src.text}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs ${st.cls}`}>
                      {st.text}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs ${scoreClass(item.geoScore)}`}>
                      GEO {item.geoScore ?? '—'}
                    </span>
                    <span className="text-xs text-gray-400">{fmtTime(item.createdAt)}</span>
                  </div>
                  <h4 className="mt-2 text-base font-semibold text-gray-900">{item.title}</h4>
                  {item.sourceNote && (
                    <p className="mt-1 text-sm text-gray-600">选题依据：{item.sourceNote}</p>
                  )}
                </div>
              </div>

              {issues.length > 0 && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                  <p className="text-sm font-medium text-red-800">
                    ⚠ 事实越界 / 命名不合规：出现事实源之外的数字或已废弃的产品名，请人工确认
                  </p>
                  <p className="mt-1.5 text-sm text-red-700">{issues.join('、')}</p>
                </div>
              )}

              {m && (
                <div className="mt-4 space-y-3 text-sm">
                  <div className="rounded-lg bg-gray-50 p-4">
                    <p className="text-xs text-gray-500">首段（≤80 字直答）</p>
                    <p className="mt-1 leading-relaxed text-gray-800">{m.hook}</p>
                  </div>

                  {m.keyData.length > 0 && (
                    <div>
                      <p className="text-xs text-gray-500">关键数据</p>
                      <ul className="mt-1.5 space-y-1 text-gray-700">
                        {m.keyData.map((k, i) => (
                          <li key={i}>
                            · {k.label}：{k.value}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {m.faqs.length > 0 && (
                    <div>
                      <p className="text-xs text-gray-500">FAQ（{m.faqs.length} 条）</p>
                      <ul className="mt-1.5 space-y-2 text-gray-700">
                        {m.faqs.map((f, i) => (
                          <li key={i}>
                            <span className="font-medium">{f.q}</span>
                            <span className="block text-gray-600">{f.a}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setExpanded((s) => ({ ...s, [item.id]: !open }))}
                    className="text-xs text-gray-500 underline"
                  >
                    {open ? '收起全文与各平台稿' : '展开全文与各平台稿'}
                  </button>

                  {open && (
                    <div className="space-y-4 border-l-2 border-gray-100 pl-4">
                      {m.body && (
                        <div>
                          <p className="text-xs text-gray-500">正文</p>
                          <pre className="mt-1.5 whitespace-pre-wrap font-sans text-sm leading-relaxed text-gray-700">
                            {m.body}
                          </pre>
                        </div>
                      )}
                      {(item.payload?.entries ?? []).map((e) => (
                        <div key={e.platform} className="rounded-lg border border-gray-200 p-4">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-gray-900">{e.label}</p>
                            <span className="text-xs text-gray-400">计划 {fmtTime(e.plannedAt)}</span>
                          </div>
                          <p className="mt-2 text-sm font-medium text-gray-800">{e.title}</p>
                          <pre className="mt-1.5 whitespace-pre-wrap font-sans text-sm leading-relaxed text-gray-600">
                            {e.body}
                          </pre>
                          {e.hashtags.length > 0 && (
                            <p className="mt-2 text-xs text-gray-500">
                              标签：{e.hashtags.map((t) => `#${t}`).join(' ')}
                            </p>
                          )}
                          {e.warnings.length > 0 && (
                            <p className="mt-2 text-xs text-amber-700">
                              适配提示：{e.warnings.join('；')}
                            </p>
                          )}
                        </div>
                      ))}
                      {item.payload?.model && (
                        <p className="text-xs text-gray-400">生成模型：{item.payload.model}</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {item.status === 'pending' && (
                <div className="mt-5 border-t border-gray-100 pt-4">
                  <input
                    type="text"
                    value={note[item.id] ?? ''}
                    onChange={(e) => setNote((s) => ({ ...s, [item.id]: e.target.value }))}
                    placeholder="审核意见（驳回时建议写清原因，便于回看 AI 的偏差）"
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-400"
                  />
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => decide(item.id, 'approve')}
                      disabled={busy !== ''}
                      className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                    >
                      {busy === item.id + 'approve' ? '落库中…' : '通过并落库'}
                    </button>
                    <button
                      type="button"
                      onClick={() => decide(item.id, 'reject')}
                      disabled={busy !== ''}
                      className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 disabled:opacity-50"
                    >
                      {busy === item.id + 'reject' ? '处理中…' : '驳回'}
                    </button>
                  </div>
                  {rowErr[item.id] && (
                    <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      {rowErr[item.id]}
                      {/已驳回|已落库|不存在|尚未/.test(rowErr[item.id]) && (
                        <span className="mt-1 block text-xs text-red-600">
                          这一条可能已被其他操作处理过，点「刷新」看最新状态
                        </span>
                      )}
                    </p>
                  )}
                </div>
              )}

              {item.reviewNote && item.status !== 'pending' && (
                <p className="mt-4 text-sm text-gray-500">
                  审核意见：{item.reviewNote}
                  {item.status === 'rejected' && (
                    <span className="mt-1 block text-xs text-gray-400">
                      填了意见就能让 AI 按意见重写这一篇
                    </span>
                  )}
                </p>
              )}

              {item.status === 'applied' && (
                <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm text-emerald-800">
                    ✓ 已落库：1 个母版 +{' '}
                    {item.appliedRefs?.entryIds?.length ?? item.payload?.entries?.length ?? 0} 个平台条目，
                    已进入 M4 发布闸门的「待审」队列。
                  </p>
                  <p className="mt-1 text-xs text-emerald-700">
                    下一步：到发布闸门点一次「审核通过」，条目就排进待发清单；到点前 30 分钟飞书会提醒你。
                  </p>
                  <Link
                    href="/console/publish"
                    className="mt-2 inline-block text-xs text-emerald-800 underline hover:text-emerald-900"
                  >
                    去发布闸门 →
                  </Link>
                </div>
              )}

              {item.status === 'rejected' && (
                <div className="mt-4 border-t border-gray-100 pt-4">
                  <p className="text-xs text-gray-500">
                    {item.reviewNote
                      ? 'AI 会按上面的驳回意见重写这一篇，再送回来给你审。'
                      : '没填驳回意见的话，AI 不知道该改什么 —— 请先在上面填一句要求。'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => decide(item.id, 'rewrite')}
                      disabled={busy !== '' || !item.reviewNote}
                      className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {busy === item.id + 'rewrite' ? 'AI 重写中…' : '按意见让 AI 重写'}
                    </button>
                    <button
                      type="button"
                      onClick={() => decide(item.id, 'reopen')}
                      disabled={busy !== ''}
                      className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 disabled:opacity-50"
                    >
                      {busy === item.id + 'reopen' ? '处理中…' : '我自己改（放回待审）'}
                    </button>
                  </div>
                  {rowErr[item.id] && (
                    <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      {rowErr[item.id]}
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>

      {/* 日报 */}
      <section className="space-y-3">
        <h3 className="text-base font-semibold text-gray-900">每日日报</h3>
        {reports.length === 0 && (
          <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
            还没有日报。
          </div>
        )}
        {reports.map((r) => (
          <div key={r.id} className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-gray-900">{r.reportDate}</p>
              <Link href="/console" className="text-xs text-gray-500 underline">
                去看板
              </Link>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-gray-700">{r.summary}</p>
            {(r.detail?.details ?? []).filter((d) => !d.ok).length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-amber-700">
                {r.detail!.details!.filter((d) => !d.ok).map((d, i) => (
                  <li key={i}>
                    · {d.title}：{d.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
