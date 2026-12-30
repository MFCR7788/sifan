'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PLATFORMS, platformLabel } from '@/lib/console/platforms';
import { ENTRY_STATUS_META, nextActions, type EntryStatus } from '@/lib/console/content-status';
import type { GateBucket, GateItem, GateView } from '@/lib/console/publish-repo';
import EntryPanel from './EntryPanel';

/**
 * M4 · 发布闸门
 *
 * 运营视角的「到点该发什么」清单：
 *   - 队列按「已过点 / 30 分钟内 / 今天稍后 / 未定时 / 已发布」分桶
 *   - 每条一个「复制发布包」（标题 + 正文 + 标签，一次进剪贴板）
 *   - 一个「打开发布后台」（账号自定义 URL 优先，其次平台默认入口）
 *   - 状态推进只给合法下一步（状态机在 content-status.ts），标记已发布可回填链接
 *
 * 页面每 30 秒自动刷新一次队列 —— 到点前 30 分钟的条目会进入顶部提醒条。
 * 飞书推送属 M9 通知中心，不在这里做。
 */

interface Account {
  id: string;
  platform: string;
  label: string;
  accountId: string | null;
  publishUrl: string | null;
  isDefault: boolean;
}

const BUCKET_META: Record<GateBucket, { label: string; hint: string; cls: string }> = {
  overdue: { label: '已过计划时间', hint: '计划时间已过仍未发布', cls: 'border-red-200 bg-red-50 text-red-700' },
  dueSoon: { label: '30 分钟内要发', hint: '现在就可以复制发布包了', cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  upcoming: { label: '今天稍后', hint: '今天晚些时候的计划', cls: 'border-gray-200 bg-white text-gray-700' },
  unscheduled: { label: '该发但未定时', hint: '已审核 / 已提醒但没有计划时间', cls: 'border-gray-200 bg-white text-gray-700' },
  later: { label: '明天及以后', hint: '提前准备即可', cls: 'border-gray-200 bg-white text-gray-500' },
  published: { label: '今天已发布', hint: '今天的产出', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
};

const ORDER: GateBucket[] = ['dueSoon', 'overdue', 'upcoming', 'unscheduled', 'later', 'published'];

function fmtTime(iso: string | null): string {
  if (!iso) return '未定时';
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function minutesUntil(iso: string | null): number | null {
  if (!iso) return null;
  return Math.round((new Date(iso).getTime() - Date.now()) / 60000);
}

export default function PublishBoard() {
  const [gate, setGate] = useState<GateView | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pubFor, setPubFor] = useState<{ id: string; url: string } | null>(null);
  const [showAccounts, setShowAccounts] = useState(false);
  /** 队列筛选：全部 / 待审 / 待处理 / 已发布 —— AI 落库的条目计划时间常在几天后，不筛容易找不到 */
  const [filter, setFilter] = useState<'all' | 'awaiting' | 'actionable' | 'published'>('all');
  const [accForm, setAccForm] = useState({
    platform: 'douyin',
    label: '',
    accountId: '',
    publishUrl: '',
    isDefault: true,
  });

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [gRes, aRes] = await Promise.all([
        fetch('/api/console/content/publish', { cache: 'no-store' }),
        fetch('/api/console/content/accounts', { cache: 'no-store' }),
      ]);
      const gJson = await gRes.json();
      if (!gRes.ok) throw new Error(gJson.error || '加载闸门失败');
      setGate(gJson as GateView);
      if (aRes.ok) {
        const aJson = await aRes.json();
        setAccounts(aJson.accounts ?? []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载闸门失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 每 30 秒静默刷新：到点前 30 分钟的条目会进入顶部提醒条
  useEffect(() => {
    const t = setInterval(() => load(true), 30_000);
    return () => clearInterval(t);
  }, [load]);

  const grouped = useMemo(() => {
    const m = new Map<GateBucket, GateItem[]>();
    for (const b of ORDER) m.set(b, []);
    gate?.items
      .filter((it) => {
        if (filter === 'all') return true;
        if (filter === 'awaiting') return it.status === 'pending_review';
        if (filter === 'actionable') return (
          ['approved', 'notified', 'publishing', 'failed'] as string[]
        ).includes(it.status);
        return it.status === 'published';
      })
      .forEach((it) => m.get(it.bucket)?.push(it));
    return m;
  }, [gate, filter]);

  async function patchEntry(id: string, payload: Record<string, unknown>, okMsg: string) {
    setBusyId(id);
    setNotice('');
    try {
      const res = await fetch(`/api/console/content/entries/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '操作失败');
      setNotice(okMsg);
      setPubFor(null);
      await load(true);
      return true;
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '操作失败');
      return false;
    } finally {
      setBusyId('');
    }
  }

  async function copyKit(it: GateItem) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(it.kit);
      } else {
        const ta = document.createElement('textarea');
        ta.value = it.kit;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedId(it.id);
      setTimeout(() => setCopiedId((cur) => (cur === it.id ? null : cur)), 2000);
    } catch {
      setNotice('复制失败：浏览器未授权剪贴板，可展开详情手动复制正文');
    }
  }

  async function addAccount() {
    if (!accForm.label.trim()) {
      setNotice('账号名称必填');
      return;
    }
    setNotice('');
    try {
      const res = await fetch('/api/console/content/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: accForm.platform,
          label: accForm.label.trim(),
          accountId: accForm.accountId.trim() || null,
          publishUrl: accForm.publishUrl.trim() || null,
          isDefault: accForm.isDefault,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '保存账号失败');
      setAccForm({ platform: accForm.platform, label: '', accountId: '', publishUrl: '', isDefault: true });
      setNotice('平台账号已保存');
      await load(true);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '保存账号失败');
    }
  }

  async function removeAccount(id: string) {
    if (!window.confirm('删除该平台账号登记？（不影响平台侧账号本身）')) return;
    try {
      const res = await fetch(`/api/console/content/accounts/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '删除失败');
      setNotice('已删除账号登记');
      await load(true);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '删除失败');
    }
  }

  if (loading && !gate) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-10 text-sm text-gray-500">
        加载发布闸门…
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        加载失败：{error}
        <button
          type="button"
          onClick={() => load()}
          className="ml-3 rounded-full border border-red-300 px-3 py-1 text-xs"
        >
          重试
        </button>
      </div>
    );
  }
  if (!gate) return null;

  const dueSoon = grouped.get('dueSoon') ?? [];

  return (
    <div className="space-y-6">
      {notice && (
        <p className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-xs text-gray-700">
          {notice}
        </p>
      )}

      {/* 顶部提醒条 */}
      {dueSoon.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-5">
          <p className="text-sm font-semibold text-amber-900">
            ⏰ 30 分钟内有 {dueSoon.length} 条内容到点
            {dueSoon.some((it) => it.status === 'pending_review') && (
              <span className="ml-2 font-normal text-amber-700">
                （其中 {dueSoon.filter((it) => it.status === 'pending_review').length} 条还没审核，在下面队列点「审核通过」即可）
              </span>
            )}
          </p>
          <ul className="mt-2 space-y-1">
            {dueSoon.map((it) => {
              const mins = minutesUntil(it.plannedAt);
              return (
                <li key={it.id} className="text-xs text-amber-800">
                  {fmtTime(it.plannedAt)} · {platformLabel(it.platform)} ·{' '}
                  {ENTRY_STATUS_META[it.status as EntryStatus]?.label ?? it.status} · {it.title}
                  {mins !== null && <span className="ml-2 font-medium">还有 {Math.max(mins, 0)} 分钟</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 指标卡 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">发布闸门</h3>
            <p className="mt-1 text-xs text-gray-500">
              今日 {gate.today}（北京时间）· 每 30 秒自动刷新 · 到点前 30 分钟进入顶部提醒
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => load()}
              className="rounded-full border border-gray-200 px-4 py-2 text-sm text-gray-700 transition-colors hover:border-gray-900"
            >
              刷新
            </button>
            <button
              type="button"
              onClick={() => setShowAccounts((v) => !v)}
              className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                showAccounts
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'border-gray-200 text-gray-700 hover:border-gray-900'
              }`}
            >
              平台账号（{accounts.length}）
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-gray-100 pt-5 md:grid-cols-5">
          {[
            { k: '待审（等审核通过）', v: gate.counts.awaitingReview, danger: false },
            { k: '待处理（该发未发）', v: gate.counts.actionable, danger: gate.counts.overdue > 0 },
            { k: '30 分钟内到点', v: gate.counts.dueSoon, danger: gate.counts.dueSoon > 0 },
            { k: '已过时未发', v: gate.counts.overdue, danger: gate.counts.overdue > 0 },
            { k: '今日已发布', v: gate.counts.published },
          ].map((s) => (
            <div key={s.k} className="rounded-lg border border-gray-100 bg-gray-50/60 px-4 py-3">
              <p className="text-xs text-gray-500">{s.k}</p>
              <p className={`lunai-num mt-1 text-2xl ${s.danger ? 'text-red-600' : 'text-gray-900'}`}>
                {s.v}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">队列筛选：</span>
          {(
            [
              { k: 'all', t: '全部' },
              { k: 'awaiting', t: `待审（${gate.counts.awaitingReview}）` },
              { k: 'actionable', t: `待处理（${gate.counts.actionable}）` },
              { k: 'published', t: '已发布' },
            ] as const
          ).map((f) => (
            <button
              key={f.k}
              type="button"
              onClick={() => setFilter(f.k)}
              className={`rounded-full border px-3.5 py-1.5 text-xs transition-colors ${
                filter === f.k
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'border-gray-200 text-gray-700 hover:border-gray-900'
              }`}
            >
              {f.t}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[0.68rem] text-gray-400">
          「待处理」指状态为 已审 / 已提醒 / 发布中 / 失败 的条目；待审条目（{gate.counts.awaitingReview} 条）
          在下面队列里点「审核通过」就能排进待发清单（也可到
          <Link href="/console/schedule" className="mx-1 underline hover:text-gray-700">
            周视图
          </Link>
          处理）。
        </p>
      </section>

      {/* 平台账号面板 */}
      {showAccounts && (
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <h4 className="text-base font-semibold text-gray-900">平台账号登记</h4>
          <p className="mt-1 text-xs text-gray-500">
            只登记「账号显示名 + 平台侧账号 ID + 发布后台链接」，<strong>不保存任何密码或授权令牌</strong>；
            同平台设为默认的账号，其发布链接会覆盖平台默认入口。
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-5">
            <label className="block">
              <span className="text-xs text-gray-500">平台</span>
              <select
                value={accForm.platform}
                onChange={(e) => setAccForm({ ...accForm, platform: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-gray-900"
              >
                {PLATFORMS.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">账号名称</span>
              <input
                value={accForm.label}
                onChange={(e) => setAccForm({ ...accForm, label: e.target.value })}
                placeholder="路耐户外官方号"
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900"
              />
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">平台侧账号 ID（可空）</span>
              <input
                value={accForm.accountId}
                onChange={(e) => setAccForm({ ...accForm, accountId: e.target.value })}
                placeholder="抖音号 / 小红书号 / 原始 ID"
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900"
              />
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">发布后台链接（可空）</span>
              <input
                value={accForm.publishUrl}
                onChange={(e) => setAccForm({ ...accForm, publishUrl: e.target.value })}
                placeholder="https://…"
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900"
              />
            </label>
            <div className="flex items-end gap-3">
              <label className="flex items-center gap-1.5 pb-2 text-xs text-gray-600">
                <input
                  type="checkbox"
                  checked={accForm.isDefault}
                  onChange={(e) => setAccForm({ ...accForm, isDefault: e.target.checked })}
                />
                设为默认
              </label>
              <button
                type="button"
                onClick={addAccount}
                className="mb-1 rounded-full bg-gray-900 px-4 py-2 text-xs text-white transition-opacity hover:opacity-85"
              >
                保存账号
              </button>
            </div>
          </div>

          {accounts.length > 0 && (
            <ul className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-100">
              {accounts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span className="text-gray-800">
                    {platformLabel(a.platform)} · {a.label}
                    {a.isDefault && (
                      <span className="ml-1.5 rounded border border-gray-900 px-1.5 py-0.5 text-[0.58rem] text-gray-900">
                        默认
                      </span>
                    )}
                    {a.accountId && <span className="ml-2 text-gray-400">ID: {a.accountId}</span>}
                    {a.publishUrl && (
                      <a
                        href={a.publishUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-gray-400 underline hover:text-gray-700"
                      >
                        发布链接
                      </a>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeAccount(a.id)}
                    className="text-xs text-gray-400 hover:text-red-600"
                  >
                    删除
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* 分桶队列 */}
      {gate.items.length === 0 && (
        <section className="rounded-xl border border-dashed border-gray-200 bg-white px-6 py-12 text-center text-sm text-gray-400">
          闸门里没有待发内容。去
          <Link href="/console/studio" className="mx-1 underline hover:text-gray-700">
            内容工坊
          </Link>
          生成平台条目，并在周视图里审核通过后就会出现在这里。
        </section>
      )}

      {gate.items.length > 0 &&
        ORDER.every((b) => (grouped.get(b) ?? []).length === 0) && (
          <section className="rounded-xl border border-dashed border-gray-200 bg-white px-6 py-10 text-center text-sm text-gray-400">
            当前筛选下没有条目。切回「全部」看看其他状态的内容。
          </section>
        )}

      {ORDER.map((b) => {
        const list = grouped.get(b) ?? [];
        if (list.length === 0) return null;
        const meta = BUCKET_META[b];
        return (
          <section key={b} className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-semibold text-gray-900">
                  {meta.label}
                  <span className="lunai-num ml-2 text-sm text-gray-400">{list.length}</span>
                </h4>
                <p className="mt-0.5 text-[0.68rem] text-gray-400">{meta.hint}</p>
              </div>
            </div>
            <div className="mt-4 space-y-3">
              {list.map((it) => {
                const status = it.status as EntryStatus;
                const stMeta = ENTRY_STATUS_META[status] ?? ENTRY_STATUS_META.draft;
                const actions = nextActions(status);
                const busy = busyId === it.id;
                const open = openId === it.id;
                return (
                  <div
                    key={it.id}
                    className={`rounded-lg border px-4 py-3 ${
                      b === 'overdue' ? 'border-red-200 bg-red-50/40' : 'border-gray-100 bg-gray-50/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">
                          <span className="lunai-num text-gray-700">{fmtTime(it.plannedAt)}</span>
                          <span className="mx-1.5">·</span>
                          {platformLabel(it.platform)}
                          <span
                            className={`ml-2 rounded border px-1.5 py-0.5 text-[0.58rem] ${stMeta.className}`}
                          >
                            {stMeta.label}
                          </span>
                          {it.accountLabel && (
                            <span className="ml-2 text-gray-400">@{it.accountLabel}</span>
                          )}
                        </p>
                        <p className="mt-1 text-sm font-medium text-gray-900">{it.title}</p>
                        {it.publishedUrl && (
                          <a
                            href={it.publishedUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 block truncate text-[0.68rem] text-gray-500 underline hover:text-gray-800"
                          >
                            {it.publishedUrl}
                          </a>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyKit(it)}
                          className="rounded-full border border-gray-900 px-3.5 py-1.5 text-xs text-gray-900 transition-colors hover:bg-gray-900 hover:text-white"
                        >
                          {copiedId === it.id ? '✓ 已复制' : '复制发布包'}
                        </button>
                        {it.publishUrl ? (
                          <a
                            href={it.publishUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-xs text-gray-700 transition-colors hover:border-gray-900"
                          >
                            打开发布后台 ↗
                          </a>
                        ) : (
                          <span className="text-[0.66rem] text-gray-400">{it.publishNote ?? '无网页入口'}</span>
                        )}
                        {actions.map((a) => {
                          const isPublish = a.to === 'published';
                          return (
                            <button
                              key={a.to}
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                if (isPublish) {
                                  setPubFor({ id: it.id, url: it.publishedUrl ?? '' });
                                } else {
                                  patchEntry(it.id, { status: a.to }, `已执行：${a.label}`);
                                }
                              }}
                              className={`rounded-full border px-3.5 py-1.5 text-xs transition-colors disabled:opacity-40 ${
                                a.to === 'cancelled' || a.to === 'failed'
                                  ? 'border-red-200 text-red-600 hover:bg-red-50'
                                  : 'border-gray-900 bg-gray-900 text-white hover:opacity-85'
                              }`}
                            >
                              {a.label}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setOpenId(open ? null : it.id)}
                          className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-500 hover:border-gray-400"
                        >
                          {open ? '收起' : '详情'}
                        </button>
                      </div>
                    </div>

                    {pubFor?.id === it.id && (
                      <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-gray-200 bg-white p-3">
                        <label className="min-w-[260px] flex-1">
                          <span className="text-xs text-gray-500">发布链接（回填，可空）</span>
                          <input
                            value={pubFor.url}
                            onChange={(e) => setPubFor({ ...pubFor, url: e.target.value })}
                            placeholder="https://…（发布后把链接贴到这里）"
                            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-1.5 text-sm outline-none focus:border-gray-900"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            patchEntry(
                              it.id,
                              { status: 'published', publishedUrl: pubFor.url.trim() || null },
                              '已标记为已发布'
                            )
                          }
                          className="rounded-full bg-gray-900 px-4 py-1.5 text-xs text-white disabled:opacity-40"
                        >
                          确认已发布
                        </button>
                        <button
                          type="button"
                          onClick={() => setPubFor(null)}
                          className="rounded-full border border-gray-200 px-3 py-1.5 text-xs text-gray-600"
                        >
                          取消
                        </button>
                      </div>
                    )}

                    {open && (
                      <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4">
                        <EntryPanel
                          key={it.id}
                          entryId={it.id}
                          onChanged={() => load(true)}
                          onClose={() => setOpenId(null)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
