'use client';

import { useCallback, useEffect, useState } from 'react';
import { platformLabel } from '@/lib/console/platforms';

/**
 * M11 · 数据导入（每日平台指标）
 *
 * 两种输入：上传 CSV/TSV 文件，或直接从 Excel 复制粘贴到文本框。
 * 流程：粘贴/上传 → 导入（后端逐行校验）→ 返回 新增/覆盖/失败 + 逐行错误。
 * 同一天×同一平台重复导入 = 覆盖（UPSERT）。
 */

interface BatchItem {
  id: string;
  filename: string | null;
  totalRows: number;
  inserted: number;
  updated: number;
  failed: number;
  errors: { row: number; message: string }[] | null;
  createdAt: string;
}

interface MetricItem {
  id: string;
  statDate: string;
  platform: string;
  impressions: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  followers: number;
  leads: number;
  orders: number;
  redemptions: number;
  revenue: number;
  note: string | null;
}

interface ImportResult {
  batchId: string;
  totalRows: number;
  inserted: number;
  updated: number;
  failed: number;
  errors: { row: number; message: string }[];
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

const PLACEHOLDER = `日期,平台,曝光,播放/阅读,点赞,评论,转发,收藏,涨粉,线索,订单,核销,营收,备注
2026-12-27,抖音,12000,8600,320,45,18,96,23,7,4,3,596,周末徒步视频
2026-12-27,小红书,6800,4200,210,32,9,140,11,5,2,1,398,`;

export default function ImportBoard() {
  const [text, setText] = useState('');
  const [filename, setFilename] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<'ok' | 'err'>('ok');

  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [rows, setRows] = useState<MetricItem[]>([]);
  const [loading, setLoading] = useState(true);

  const say = (msg: string, tone: 'ok' | 'err' = 'ok') => {
    setNotice(msg);
    setNoticeTone(tone);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, mRes] = await Promise.all([
        fetch('/api/console/content/metrics/batches?limit=10', { cache: 'no-store' }),
        fetch('/api/console/content/metrics?days=14', { cache: 'no-store' }),
      ]);
      const bJson = await bRes.json();
      const mJson = await mRes.json();
      if (bRes.ok) setBatches(bJson.batches ?? []);
      if (mRes.ok) setRows(mJson.rows ?? []);
    } catch {
      /* 加载失败时保留空态 */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 2_000_000) {
      say('文件超过 2MB，请拆分后导入', 'err');
      e.target.value = '';
      return;
    }
    try {
      const content = await f.text();
      setText(content);
      setFilename(f.name);
      setResult(null);
      say(`已读取文件 ${f.name}（${content.split(/\r?\n/).filter((l) => l.trim()).length} 行），点「导入数据」开始`);
    } catch {
      say('读取文件失败，请确认是文本型 CSV/TSV', 'err');
    }
    e.target.value = '';
  }

  async function doImport() {
    if (!text.trim()) {
      say('先把表格粘贴到文本框，或上传 CSV 文件', 'err');
      return;
    }
    setBusy(true);
    setNotice('');
    setResult(null);
    try {
      const res = await fetch('/api/console/content/metrics/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, filename }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '导入失败');
      setResult(json as ImportResult);
      const okCount = json.inserted + json.updated;
      say(
        `导入完成：新增 ${json.inserted} 条、覆盖 ${json.updated} 条${
          json.failed ? `、失败 ${json.failed} 行` : ''
        }${okCount === 0 && json.failed === 0 ? '（没有数据行）' : ''}`,
        json.failed > 0 && okCount === 0 ? 'err' : 'ok'
      );
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : '导入失败', 'err');
    } finally {
      setBusy(false);
    }
  }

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

      {/* 导入 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="text-base font-semibold text-gray-900">导入每日平台数据</h4>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-gray-500">
              从各平台后台（创作者中心 / 商家后台）导出或抄录日维度数据，整理成一张表。第一行是表头，
              列名认中文别名（曝光/展现、播放/阅读、营收/金额…），平台可写中文名或平台键；空单元格按 0。
              同一天同一平台再次导入会覆盖旧值。
            </p>
          </div>
          <a
            href="/api/console/content/metrics/template"
            className="shrink-0 rounded-full border border-gray-200 px-3.5 py-1.5 text-xs text-gray-700 transition-colors hover:border-gray-900"
          >
            下载 CSV 模板 ↓
          </a>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-xs text-gray-700 transition-colors hover:border-gray-900">
            <span>📄 选择 CSV / TSV 文件</span>
            <input type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={onFile} />
          </label>
          {filename && <span className="text-[0.68rem] text-gray-500">已选：{filename}</span>}
          <span className="text-[0.65rem] text-gray-400">或者直接把 Excel 里的表格复制粘贴到下面</span>
        </div>

        <textarea
          className="mt-3 min-h-[160px] w-full rounded-lg border border-gray-200 bg-white px-3 py-2 font-mono text-xs text-gray-900 outline-none focus:border-gray-900"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setResult(null);
          }}
          placeholder={PLACEHOLDER}
        />

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={doImport}
            disabled={busy}
            className="rounded-full bg-gray-900 px-5 py-2 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-40"
          >
            {busy ? '导入中…' : '导入数据'}
          </button>
          <button
            type="button"
            onClick={() => {
              setText('');
              setFilename(null);
              setResult(null);
              setNotice('');
            }}
            className="rounded-full border border-gray-200 px-4 py-2 text-sm text-gray-600"
          >
            清空
          </button>
          <span className="text-[0.65rem] text-gray-400">单次最多 2000 行</span>
        </div>

        {result && (
          <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50/60 p-4">
            <div className="flex flex-wrap gap-4 text-xs text-gray-700">
              <span>
                数据行 <span className="lunai-num font-semibold">{result.totalRows}</span>
              </span>
              <span>
                新增 <span className="lunai-num font-semibold text-emerald-700">{result.inserted}</span>
              </span>
              <span>
                覆盖 <span className="lunai-num font-semibold text-sky-700">{result.updated}</span>
              </span>
              <span>
                失败 <span className={`lunai-num font-semibold ${result.failed ? 'text-red-600' : 'text-gray-400'}`}>{result.failed}</span>
              </span>
            </div>
            {result.errors.length > 0 && (
              <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto">
                {result.errors.map((e, i) => (
                  <li key={i} className="text-[0.7rem] text-red-600">
                    第 {e.row} 行：{e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* 批次记录 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <h4 className="text-base font-semibold text-gray-900">导入批次记录</h4>
        {loading && batches.length === 0 ? (
          <p className="mt-4 text-xs text-gray-400">加载中…</p>
        ) : batches.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-gray-200 px-4 py-8 text-center text-xs text-gray-400">
            还没有导入记录
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-left text-[0.65rem] text-gray-400">
                  <th className="py-2 pr-3 font-normal">时间</th>
                  <th className="py-2 pr-3 font-normal">文件</th>
                  <th className="py-2 pr-3 text-right font-normal">数据行</th>
                  <th className="py-2 pr-3 text-right font-normal">新增</th>
                  <th className="py-2 pr-3 text-right font-normal">覆盖</th>
                  <th className="py-2 text-right font-normal">失败</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id} className="border-b border-gray-50 last:border-0">
                    <td className="lunai-num whitespace-nowrap py-2 pr-3 text-gray-600">{fmtTime(b.createdAt)}</td>
                    <td className="max-w-[220px] truncate py-2 pr-3 text-gray-800">{b.filename ?? '粘贴导入'}</td>
                    <td className="lunai-num py-2 pr-3 text-right">{b.totalRows}</td>
                    <td className="lunai-num py-2 pr-3 text-right text-emerald-700">{b.inserted}</td>
                    <td className="lunai-num py-2 pr-3 text-right text-sky-700">{b.updated}</td>
                    <td className={`lunai-num py-2 text-right ${b.failed ? 'text-red-600' : 'text-gray-400'}`}>{b.failed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 已导入数据 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-base font-semibold text-gray-900">已导入数据（近 14 天）</h4>
          <span className="text-[0.68rem] text-gray-400">共 {rows.length} 条 · 看板流量与转化即来自这些数据</span>
        </div>
        {rows.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-gray-200 px-4 py-8 text-center text-xs text-gray-400">
            暂无数据。导入后会显示在这里，同时出现在「数据看板」的流量与转化卡片。
          </p>
        ) : (
          <div className="mt-3 max-h-[420px] overflow-auto">
            <table className="w-full min-w-[980px] border-collapse text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-gray-100 text-right text-[0.65rem] text-gray-400">
                  <th className="py-2 pr-3 text-left font-normal">日期</th>
                  <th className="py-2 pr-3 text-left font-normal">平台</th>
                  <th className="py-2 pr-3 font-normal">曝光</th>
                  <th className="py-2 pr-3 font-normal">播放/阅读</th>
                  <th className="py-2 pr-3 font-normal">点赞</th>
                  <th className="py-2 pr-3 font-normal">评论</th>
                  <th className="py-2 pr-3 font-normal">转发</th>
                  <th className="py-2 pr-3 font-normal">收藏</th>
                  <th className="py-2 pr-3 font-normal">涨粉</th>
                  <th className="py-2 pr-3 font-normal">线索</th>
                  <th className="py-2 pr-3 font-normal">订单</th>
                  <th className="py-2 pr-3 font-normal">核销</th>
                  <th className="py-2 font-normal">营收</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 text-gray-700 last:border-0">
                    <td className="lunai-num whitespace-nowrap py-1.5 pr-3 text-left">{r.statDate}</td>
                    <td className="whitespace-nowrap py-1.5 pr-3 text-left">{platformLabel(r.platform)}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.impressions.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.views.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.likes.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.comments.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.shares.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.saves.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.followers.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.leads.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.orders.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 pr-3 text-right">{r.redemptions.toLocaleString()}</td>
                    <td className="lunai-num py-1.5 text-right">¥{r.revenue.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
