'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

/**
 * M10 · 客户裂变
 *
 * 1. 选一条已发布内容（或自定义落地页）→ 选渠道 → 生成带参短链 /r/<code>
 * 2. 一键复制短链，或把短链渲染成竖版分享海报（浏览器 canvas 出图，不依赖服务器渲染）
 * 3. 裂变效果：每个短链的访问量 / 独立访客 / 近 7 天访问 + 渠道汇总 + 14 天趋势
 */

interface LinkRow {
  id: string;
  code: string;
  title: string;
  channel: string;
  platform: string | null;
  targetUrl: string;
  entryId: string | null;
  createdAt: string;
  visits: number;
  uniqueVisitors: number;
  visits7d: number;
  lastVisitAt: string | null;
  shortUrl: string;
}

interface Summary {
  linkCount: number;
  totalVisits: number;
  totalUnique: number;
  visits7d: number;
  byChannel: { channel: string; label: string; visits: number; links: number }[];
}

interface ChannelMeta {
  key: string;
  label: string;
  desc: string;
}

interface TrendPoint {
  day: string;
  visits: number;
  uniqueVisitors: number;
}

interface EntryOpt {
  id: string;
  title: string | null;
  platform: string;
  publishedUrl: string | null;
  masterTitle: string | null;
  publishedAt: string | null;
}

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

/** 竖版分享海报（1080×1440）：近黑底 + 香槟金点缀，纯 canvas，无依赖 */
function renderPoster(link: LinkRow, channelLabel: string): Promise<Blob> {
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // 背景
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(0, 0, W, H);
  // 顶部金线
  ctx.fillStyle = '#c8a96a';
  ctx.fillRect(88, 120, 72, 4);
  // 品牌
  ctx.fillStyle = '#f5f1e8';
  ctx.font = '600 34px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText('路耐 LUNAI', 88, 90);
  ctx.fillStyle = '#8a7442';
  ctx.font = '400 24px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText('轻量山系冲锋衣', 88, 186);

  // 标题自动换行（按宽度）
  const maxW = W - 88 * 2;
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 68px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  const chars = Array.from(link.title || '路耐户外分享');
  let line = '';
  const lines: string[] = [];
  for (const ch of chars) {
    if (ctx.measureText(line + ch).width > maxW && line) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  let y = 300;
  for (const l of lines.slice(0, 5)) {
    ctx.fillText(l, 88, y);
    y += 92;
  }

  // 渠道标签
  const tagY = Math.min(y + 20, 760);
  ctx.fillStyle = '#c8a96a';
  ctx.font = '500 26px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText(`#${channelLabel}`, 88, tagY);

  // 中部留白：产品图/静物位
  ctx.strokeStyle = 'rgba(200,169,106,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(88, tagY + 44, W - 176, 380);
  ctx.fillStyle = 'rgba(200,169,106,0.18)';
  ctx.font = '400 28px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('把这里换成产品图 / 门店图（1080×380）', W / 2, tagY + 244);
  ctx.textAlign = 'left';

  // 短链块
  const boxY = 1280;
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(88, boxY, W - 176, 92);
  ctx.fillStyle = '#c8a96a';
  ctx.font = '500 26px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText('打开链接 / 扫码查看', 112, boxY + 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 32px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(link.shortUrl.replace(/^https?:\/\//, ''), 112, boxY + 74);

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b as Blob), 'image/png', 0.95));
}

export default function ReferralBoard() {
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [channels, setChannels] = useState<ChannelMeta[]>([]);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [entries, setEntries] = useState<EntryOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');

  const [entryId, setEntryId] = useState('');
  const [title, setTitle] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [channel, setChannel] = useState('staff');

  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<'ok' | 'err'>('ok');
  const [lastLink, setLastLink] = useState<LinkRow | null>(null);
  const [openId, setOpenId] = useState('');
  const [events, setEvents] = useState<Record<string, { id: string; ua: string | null; createdAt: string }[]>>({});

  const say = (msg: string, tone: 'ok' | 'err' = 'ok') => {
    setNotice(msg);
    setNoticeTone(tone);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr('');
    try {
      const [r1, r2] = await Promise.all([
        fetch('/api/console/referral/links?limit=100', { cache: 'no-store' }),
        fetch('/api/console/content/entries?status=published&limit=200', { cache: 'no-store' }),
      ]);
      const j1 = await r1.json();
      if (!r1.ok) throw new Error(j1.error || '加载失败');
      setLinks(j1.links ?? []);
      setSummary(j1.summary ?? null);
      setChannels(j1.channels ?? []);
      setTrend(j1.trend ?? []);
      if (r2.ok) {
        const j2 = await r2.json();
        setEntries(j2.entries ?? []);
      }
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const channelLabel = useCallback(
    (key: string) => channels.find((c) => c.key === key)?.label ?? key,
    [channels]
  );

  const selectedEntry = useMemo(() => entries.find((e) => e.id === entryId) ?? null, [entries, entryId]);

  async function createLink() {
    setBusy('create');
    setNotice('');
    try {
      const res = await fetch('/api/console/referral/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entryId: entryId || undefined,
          title: title.trim() || undefined,
          targetUrl: targetUrl.trim() || undefined,
          channel,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '生成失败');
      const created = json.link as LinkRow;
      setLastLink(created);
      say(`短链已生成：${created.shortUrl}`);
      setTitle('');
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '生成失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      say('已复制到剪贴板');
    } catch {
      say('复制失败，请手动选中复制', 'err');
    }
  }

  async function downloadPoster(link: LinkRow) {
    setBusy(`poster-${link.id}`);
    try {
      const blob = await renderPoster(link, channelLabel(link.channel));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lunai-referral-${link.code}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      say(`海报已生成（${link.code}.png）`);
    } catch (e) {
      say(e instanceof Error ? e.message : '海报生成失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function removeLink(link: LinkRow) {
    if (!window.confirm(`确认删除短链 ${link.shortUrl}？已记录的访问数据会一并清除。`)) return;
    setBusy(`del-${link.id}`);
    try {
      const res = await fetch(`/api/console/referral/links/${link.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '删除失败');
      say('短链已删除');
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '删除失败', 'err');
    } finally {
      setBusy('');
    }
  }

  async function toggleEvents(link: LinkRow) {
    if (openId === link.id) {
      setOpenId('');
      return;
    }
    setOpenId(link.id);
    if (!events[link.id]) {
      try {
        const res = await fetch(`/api/console/referral/links/${link.id}?limit=20`, { cache: 'no-store' });
        const json = await res.json();
        if (res.ok) setEvents((p) => ({ ...p, [link.id]: json.events ?? [] }));
      } catch {
        /* 事件明细是辅助信息，失败不提示 */
      }
    }
  }

  const maxVisits = Math.max(1, ...trend.map((t) => t.visits));

  return (
    <div className="space-y-8">
      {notice && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            noticeTone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {notice}
        </div>
      )}
      {loadErr && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          加载失败：{loadErr}
        </div>
      )}

      {/* 汇总 */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { k: '短链数', v: summary?.linkCount ?? 0, unit: '条' },
          { k: '总访问', v: summary?.totalVisits ?? 0, unit: '次' },
          { k: '独立访客', v: summary?.totalUnique ?? 0, unit: '人' },
          { k: '近 7 天访问', v: summary?.visits7d ?? 0, unit: '次' },
        ].map((s) => (
          <div key={s.k} className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-xs text-gray-500">{s.k}</p>
            <p className="lunai-num mt-1.5 text-2xl text-gray-900">
              {s.v}
              <span className="ml-1 text-xs text-gray-400">{s.unit}</span>
            </p>
          </div>
        ))}
      </section>

      {/* 生成短链 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <h3 className="text-base font-semibold text-gray-900">生成分享短链</h3>
        <p className="mt-1 text-sm text-gray-500">
          选一条已发布内容（或填任意落地页）→ 选渠道 → 得到 <code className="rounded bg-gray-100 px-1">/r/xxxxxx</code>{' '}
          短链。点开会自动带 utm 参数并记一次访问。
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-gray-600">
            已发布内容（可选）
            <select
              value={entryId}
              onChange={(e) => {
                setEntryId(e.target.value);
                const en = entries.find((x) => x.id === e.target.value);
                if (en) {
                  if (en.publishedUrl) setTargetUrl(en.publishedUrl);
                  setTitle(en.title || en.masterTitle || '');
                }
              }}
              className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            >
              <option value="">— 不挂内容，用下面的自定义链接 —</option>
              {entries.map((e) => (
                <option key={e.id} value={e.id}>
                  {(e.title || e.masterTitle || '（无标题）').slice(0, 40)} · {e.platform}
                  {e.publishedUrl ? '' : '（无发布链接）'}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-gray-600">
            渠道
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            >
              {(channels.length > 0 ? channels : [{ key: 'staff', label: '员工转发', desc: '' }]).map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}（{c.key}）
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-gray-600">
            分享标题（海报与列表用）
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="如：路耐 10000mm 冲锋衣 4 色可选"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
            />
          </label>
          <label className="text-xs text-gray-600">
            目标落地页（http/https）
            <input
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://www.zjsifan.com/products"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
            />
          </label>
        </div>
        {selectedEntry && !selectedEntry.publishedUrl && (
          <p className="mt-2 text-xs text-amber-700">
            该条目没有回填发布链接 —— 请填一个落地页（比如官网产品页或门店页），否则无法生成。
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={createLink}
            disabled={busy === 'create'}
            className="rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {busy === 'create' ? '生成中…' : '生成短链'}
          </button>
          <span className="text-xs text-gray-400">渠道说明：{channels.find((c) => c.key === channel)?.desc ?? '—'}</span>
        </div>

        {lastLink && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-emerald-700">刚生成的短链</p>
              <p className="mt-1 truncate font-mono text-sm text-emerald-900">{lastLink.shortUrl}</p>
            </div>
            <button
              type="button"
              onClick={() => copyText(lastLink.shortUrl)}
              className="rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs text-emerald-800 hover:bg-emerald-100"
            >
              复制短链
            </button>
            <button
              type="button"
              onClick={() => downloadPoster(lastLink)}
              className="rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs text-emerald-800 hover:bg-emerald-100"
            >
              下载海报
            </button>
          </div>
        )}
      </section>

      {/* 渠道汇总 + 趋势 */}
      <section className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <h3 className="text-base font-semibold text-gray-900">渠道汇总</h3>
          <ul className="mt-4 space-y-2.5">
            {(summary?.byChannel ?? []).map((c) => (
              <li key={c.channel} className="flex items-center gap-3">
                <span className="w-24 text-sm text-gray-700">{c.label}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-gray-900"
                    style={{
                      width: `${Math.min(100, (c.visits / Math.max(1, summary?.totalVisits ?? 1)) * 100)}%`,
                    }}
                  />
                </div>
                <span className="lunai-num w-24 text-right text-sm text-gray-900">
                  {c.visits} 次 · {c.links} 链
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <h3 className="text-base font-semibold text-gray-900">近 14 天访问</h3>
          {trend.length === 0 ? (
            <p className="mt-4 text-sm text-gray-400">还没有访问记录。短链被点开后会在这里出现。</p>
          ) : (
            <div className="mt-5 flex h-28 items-end gap-1">
              {trend.map((t) => (
                <div key={t.day} className="flex-1" title={`${t.day}：${t.visits} 次 / ${t.uniqueVisitors} 人`}>
                  <div
                    className="w-full rounded-t bg-gray-900"
                    style={{ height: `${Math.max(4, (t.visits / maxVisits) * 100)}%` }}
                  />
                </div>
              ))}
            </div>
          )}
          {trend.length > 0 && (
            <div className="mt-1 flex justify-between text-[0.62rem] text-gray-400">
              <span>{trend[0]?.day.slice(5)}</span>
              <span>{trend[trend.length - 1]?.day.slice(5)}</span>
            </div>
          )}
        </div>
      </section>

      {/* 短链列表 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-900">分享短链</h3>
          <button
            type="button"
            onClick={load}
            className="rounded-md border border-gray-300 px-2.5 py-1 text-xs text-gray-600 hover:border-gray-400"
          >
            刷新
          </button>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-xs text-gray-500">
                <th className="py-2 pr-3 font-medium">标题</th>
                <th className="py-2 pr-3 font-medium">渠道</th>
                <th className="py-2 pr-3 font-medium">短链</th>
                <th className="py-2 pr-3 text-right font-medium">访问</th>
                <th className="py-2 pr-3 text-right font-medium">独立</th>
                <th className="py-2 pr-3 text-right font-medium">近 7 天</th>
                <th className="py-2 pr-3 font-medium">创建</th>
                <th className="py-2 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {links.map((l) => (
                <tr key={l.id} className="border-b border-gray-100 align-top">
                  <td className="py-3 pr-3">
                    <div className="max-w-[220px] truncate text-gray-900" title={l.title}>
                      {l.title}
                    </div>
                    <div className="mt-0.5 max-w-[220px] truncate text-[0.65rem] text-gray-400" title={l.targetUrl}>
                      → {l.targetUrl}
                    </div>
                    {openId === l.id && (
                      <div className="mt-1.5 space-y-1 text-[0.68rem] text-gray-500">
                        {(events[l.id] ?? []).length === 0 && <span>暂无访问事件</span>}
                        {(events[l.id] ?? []).slice(0, 5).map((ev) => (
                          <div key={ev.id} className="truncate" title={ev.ua ?? ''}>
                            {fmtTime(ev.createdAt)} · {(ev.ua ?? '未知设备').slice(0, 36)}
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-3 text-xs text-gray-600">{channelLabel(l.channel)}</td>
                  <td className="py-3 pr-3">
                    <code className="rounded bg-gray-100 px-1.5 py-0.5 text-[0.7rem] text-gray-700">
                      /r/{l.code}
                    </code>
                  </td>
                  <td className="lunai-num py-3 pr-3 text-right text-gray-900">{l.visits}</td>
                  <td className="lunai-num py-3 pr-3 text-right text-gray-900">{l.uniqueVisitors}</td>
                  <td className="lunai-num py-3 pr-3 text-right text-gray-900">{l.visits7d}</td>
                  <td className="py-3 pr-3 text-xs text-gray-500">{fmtTime(l.createdAt)}</td>
                  <td className="py-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyText(l.shortUrl)}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:border-gray-400"
                      >
                        复制
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadPoster(l)}
                        disabled={busy === `poster-${l.id}`}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:border-gray-400 disabled:opacity-50"
                      >
                        海报
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleEvents(l)}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:border-gray-400"
                      >
                        {openId === l.id ? '收起' : '明细'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLink(l)}
                        disabled={busy === `del-${l.id}`}
                        className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {links.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-gray-400">
                    还没有短链。上面选一条已发布内容，点「生成短链」开始。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
