'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { NOTIFY_KIND_META, NOTIFY_LEVEL_CLASS, type NotifyKind } from '@/lib/console/notify';

/**
 * M9 · 通知中心
 *
 * 三块：
 *   1. 飞书机器人 webhook 配置（存 console_settings，只返回打码地址）
 *   2. 调度操作：立即检查并推送（与生产 crontab 每 2 分钟调的是同一个 dispatch）
 *   3. 通知列表：到点提醒 / 过点未发 / 发布失败 / 昨日未导入 / GEO 告警
 */

interface NotifyItem {
  id: string;
  kind: string;
  level: string;
  title: string;
  body: string | null;
  link: string | null;
  feishuStatus: string;
  feishuError: string | null;
  readAt: string | null;
  createdAt: string;
}

interface FeishuStatus {
  configured: boolean;
  webhookMasked: string | null;
  hasSecret: boolean;
}

function fmtTime(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const s = new Date(d.getTime() + 8 * 3600_000);
  const mm = String(s.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(s.getUTCDate()).padStart(2, '0');
  const hh = String(s.getUTCHours()).padStart(2, '0');
  const mi = String(s.getUTCMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

const FEISHU_LABEL: Record<string, { text: string; cls: string }> = {
  sent: { text: '已推飞书', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  failed: { text: '飞书推送失败', cls: 'border-red-200 bg-red-50 text-red-700' },
  pending: { text: '待推送', cls: 'border-sky-200 bg-sky-50 text-sky-700' },
  skipped: { text: '仅站内', cls: 'border-gray-200 bg-gray-50 text-gray-500' },
};

export default function NotificationsBoard() {
  const [items, setItems] = useState<NotifyItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [feishu, setFeishu] = useState<FeishuStatus>({ configured: false, webhookMasked: null, hasSecret: false });
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');

  const [webhookUrl, setWebhookUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<'ok' | 'err'>('ok');

  const say = (msg: string, tone: 'ok' | 'err' = 'ok') => {
    setNotice(msg);
    setNoticeTone(tone);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr('');
    try {
      const res = await fetch('/api/console/notifications?limit=60', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '加载失败');
      setItems(json.items ?? []);
      setUnread(json.unread ?? 0);
      setFeishu(json.feishu ?? { configured: false, webhookMasked: null, hasSecret: false });
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function dispatchNow() {
    setBusy('dispatch');
    setNotice('');
    try {
      const res = await fetch('/api/console/notifications/dispatch', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '调度失败');
      say(
        `检查完成：新生成 ${json.created} 条，飞书已推 ${json.sent} 条${
          json.failed ? `，失败 ${json.failed} 条` : ''
        }${!json.feishuConfigured ? '（未配置飞书，仅站内）' : ''}`
      );
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '调度失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function saveWebhook() {
    if (!webhookUrl.trim()) {
      say('请粘贴飞书自定义机器人的 webhook 地址', 'err');
      return;
    }
    setBusy('save');
    setNotice('');
    try {
      const res = await fetch('/api/console/notifications/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: webhookUrl.trim(), secret: secret.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '保存失败');
      setWebhookUrl('');
      setSecret('');
      setFeishu(json.feishu);
      say('飞书 webhook 已保存。点「发送测试」验证是否打通');
    } catch (e) {
      say(e instanceof Error ? e.message : '保存失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function sendTest() {
    setBusy('test');
    setNotice('');
    try {
      const res = await fetch('/api/console/notifications/test', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '发送失败');
      say('测试通知已发出，去飞书群里看一眼');
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '发送失败', 'err');
      await load();
    } finally {
      setBusy('');
    }
  }

  async function clearWebhook() {
    if (!window.confirm('清除后飞书推送停止，通知只留在站内。确认清除？')) return;
    setBusy('clear');
    try {
      const res = await fetch('/api/console/notifications/settings', { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '清除失败');
      setFeishu(json.feishu);
      say('已清除飞书配置');
    } catch (e) {
      say(e instanceof Error ? e.message : '清除失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function readAll() {
    try {
      const res = await fetch('/api/console/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      if (res.ok) await load();
    } catch {
      /* 标记失败不影响浏览 */
    }
  }

  async function readOne(id: string) {
    try {
      await fetch('/api/console/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [id] }),
      });
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, readAt: new Date().toISOString() } : it)));
      setUnread((n) => Math.max(0, n - 1));
    } catch {
      /* 忽略 */
    }
  }

  const inputCls =
    'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-gray-900';

  return (
    <div className="space-y-6">
      {notice && (
        <p
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            noticeTone === 'err'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-gray-200 bg-white text-gray-700'
          }`}
        >
          {notice}
        </p>
      )}

      {/* 飞书配置 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="text-base font-semibold text-gray-900">飞书推送</h4>
            <p className="mt-1 text-xs leading-relaxed text-gray-500">
              在飞书群 → 群设置 → 群机器人 → 添加「自定义机器人」，复制 webhook 地址粘贴到这里。到点提醒 / 过点未发 / 发布失败 / 昨日未导入 / GEO 低分都会推到群里，手机上就能收到。
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[0.65rem] ${
              feishu.configured
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-gray-200 bg-gray-50 text-gray-500'
            }`}
          >
            {feishu.configured ? `已配置 · ${feishu.webhookMasked}` : '未配置 · 仅站内通知'}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_200px_auto]">
          <label className="block">
            <span className="text-xs text-gray-500">
              Webhook 地址{feishu.configured ? '（重新粘贴可覆盖）' : ''}
            </span>
            <input
              className={inputCls}
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/…"
            />
          </label>
          <label className="block">
            <span className="text-xs text-gray-500">
              签名密钥（可选{feishu.hasSecret ? '，已设' : ''}）
            </span>
            <input
              className={inputCls}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="机器人开启签名校验时填"
            />
          </label>
          <div className="flex flex-wrap items-end gap-2 pb-0.5">
            <button
              type="button"
              onClick={saveWebhook}
              disabled={busy !== ''}
              className="rounded-full bg-gray-900 px-4 py-2 text-xs text-white transition-opacity hover:opacity-85 disabled:opacity-40"
            >
              {busy === 'save' ? '保存中…' : '保存配置'}
            </button>
            <button
              type="button"
              onClick={sendTest}
              disabled={busy !== '' || !feishu.configured}
              className="rounded-full border border-gray-900 px-4 py-2 text-xs text-gray-900 transition-colors hover:bg-gray-900 hover:text-white disabled:opacity-40"
            >
              {busy === 'test' ? '发送中…' : '发送测试'}
            </button>
            {feishu.configured && (
              <button
                type="button"
                onClick={clearWebhook}
                disabled={busy !== ''}
                className="rounded-full border border-red-200 px-3 py-2 text-xs text-red-600 disabled:opacity-40"
              >
                清除
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 通知列表 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-semibold text-gray-900">
              通知记录
              {unread > 0 && (
                <span className="ml-2 rounded-full bg-gray-900 px-2 py-0.5 text-[0.62rem] text-white">
                  {unread} 条未读
                </span>
              )}
            </h4>
            <p className="mt-1 text-xs text-gray-500">
              生产环境每 2 分钟自动检查一次；也可以点右侧立即检查。同一事件只提醒一次，不重复推送。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={dispatchNow}
              disabled={busy !== ''}
              className="rounded-full bg-gray-900 px-4 py-2 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-40"
            >
              {busy === 'dispatch' ? '检查中…' : '立即检查并推送'}
            </button>
            <button
              type="button"
              onClick={readAll}
              disabled={unread === 0}
              className="rounded-full border border-gray-200 px-4 py-2 text-sm text-gray-700 transition-colors hover:border-gray-900 disabled:opacity-40"
            >
              全部标为已读
            </button>
          </div>
        </div>

        {loading && items.length === 0 && (
          <p className="mt-6 text-xs text-gray-400">加载通知中…</p>
        )}
        {loadErr && <p className="mt-6 text-xs text-red-600">加载失败：{loadErr}</p>}
        {!loading && !loadErr && items.length === 0 && (
          <p className="mt-6 rounded-lg border border-dashed border-gray-200 px-4 py-10 text-center text-xs text-gray-400">
            还没有通知。点「立即检查并推送」看看当前有没有到点或过点的条目。
          </p>
        )}

        <ul className="mt-5 space-y-2.5">
          {items.map((n) => {
            const kindMeta = NOTIFY_KIND_META[n.kind as NotifyKind];
            const levelCls = NOTIFY_LEVEL_CLASS[n.level] ?? NOTIFY_LEVEL_CLASS.info;
            const fs = FEISHU_LABEL[n.feishuStatus] ?? FEISHU_LABEL.skipped;
            const unreadItem = !n.readAt;
            return (
              <li
                key={n.id}
                onClick={() => unreadItem && readOne(n.id)}
                className={`rounded-lg border px-4 py-3 ${
                  unreadItem ? 'border-gray-900/15 bg-gray-900/[0.02]' : 'border-gray-100 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {unreadItem && <span className="inline-block h-1.5 w-1.5 rounded-full bg-gray-900" />}
                  <span className={`rounded border px-1.5 py-0.5 text-[0.6rem] ${levelCls}`}>
                    {kindMeta?.label ?? n.kind}
                  </span>
                  <span className={`rounded border px-1.5 py-0.5 text-[0.58rem] ${fs.cls}`}>
                    {fs.text}
                  </span>
                  <span className="lunai-num ml-auto text-[0.62rem] text-gray-400">
                    {fmtTime(n.createdAt)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-gray-900">{n.title}</p>
                {n.body && <p className="mt-1 text-xs leading-relaxed text-gray-600">{n.body}</p>}
                {n.feishuStatus === 'failed' && n.feishuError && (
                  <p className="mt-1 text-[0.65rem] text-red-600">飞书返回：{n.feishuError}</p>
                )}
                {n.link && (
                  <Link
                    href={n.link}
                    className="mt-1.5 inline-block text-[0.68rem] text-gray-500 underline hover:text-gray-900"
                  >
                    去处理 →
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
