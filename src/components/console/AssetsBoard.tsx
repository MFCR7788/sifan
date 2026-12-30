'use client';

import { useCallback, useEffect, useState } from 'react';
import { PLATFORMS, platformLabel } from '@/lib/console/platforms';
import { ENTRY_STATUS_META, type EntryStatus } from '@/lib/console/content-status';

/**
 * M3 · 素材库
 *
 * 两条入库方式：
 *   1. 上传文件（≤20MB，图片 / mp4 / mov / webm / pdf）→ 落盘，按 id 取文件
 *   2. 外链登记（已有图片地址，如官网 /assets 图库）
 *
 * 能力：标题 / 产品 / 颜色 / 场景 / 平台 / 标签 / 备注 多词全文检索；
 *       智能分类预填（按文件名规则打标）、素材包（成组引用）、
 *       素材挂到内容条目（写入 content_entries.mediaIds）并做引用反查。
 *
 * 智能分类为本地规则引擎（关键词表，不调用外部模型）；OCR 未做。
 */

interface Asset {
  id: string;
  kind: string;
  title: string;
  url: string | null;
  storageKey: string | null;
  mime: string | null;
  sizeBytes: number | null;
  product: string | null;
  color: string | null;
  scene: string | null;
  platform: string | null;
  tags: string[] | null;
  note: string | null;
  createdAt: string;
  updatedAt: string | null;
}

interface UsageRow {
  id: string;
  platform: string;
  status: string;
  title: string | null;
  plannedAt: string | null;
  masterTitle: string | null;
}

interface EntryOption {
  id: string;
  platform: string;
  title: string | null;
  masterTitle: string | null;
  plannedAt: string | null;
  status: string;
}

interface AssetPackItem {
  id: string;
  name: string;
  description: string | null;
  assetIds: string[];
  createdAt: string;
  assets: { id: string; title: string; kind: string }[];
}

interface Suggest {
  kind: string;
  product: string;
  color: string;
  scene: string;
  platform: string;
  tags: string[];
  hits: string[];
}

const FIELD =
  'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-gray-900';

function assetSrc(a: Asset): string {
  if (a.url) return a.url;
  return `/api/console/content/assets/${a.id}/file`;
}

function fmtSize(n: number | null): string {
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function fmtTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  return `${d.toISOString().slice(0, 10)} ${String(d.getUTCHours()).padStart(2, '0')}:${String(
    d.getUTCMinutes()
  ).padStart(2, '0')}`;
}

export default function AssetsBoard() {
  const [items, setItems] = useState<Asset[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');

  // 上传 / 登记表单
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    title: '',
    url: '',
    product: '',
    color: '',
    scene: '',
    platform: '',
    tags: '',
    note: '',
  });
  const [busy, setBusy] = useState('');

  // 选中素材的详情 / 引用
  const [openId, setOpenId] = useState<string | null>(null);
  const [edit, setEdit] = useState({
    title: '',
    product: '',
    color: '',
    scene: '',
    platform: '',
    tags: '',
    note: '',
  });
  const [usage, setUsage] = useState<UsageRow[]>([]);
  const [entries, setEntries] = useState<EntryOption[]>([]);
  const [attachTo, setAttachTo] = useState('');

  // 智能分类预填提示
  const [suggestNote, setSuggestNote] = useState('');
  // 素材包
  const [selected, setSelected] = useState<string[]>([]);
  const [packs, setPacks] = useState<AssetPackItem[]>([]);
  const [packName, setPackName] = useState('');
  const [packDesc, setPackDesc] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set('q', q.trim());
      if (kind) sp.set('kind', kind);
      const res = await fetch(`/api/console/content/assets?${sp.toString()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '加载素材失败');
      setItems(json.items ?? []);
      setTotal(json.total ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载素材失败');
    } finally {
      setLoading(false);
    }
  }, [q, kind]);

  useEffect(() => {
    load();
  }, [load]);

  const loadPacks = useCallback(async () => {
    try {
      const res = await fetch('/api/console/content/asset-packs', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok) setPacks(json.packs ?? []);
    } catch {
      /* 素材包加载失败不影响素材浏览 */
    }
  }, []);

  useEffect(() => {
    loadPacks();
  }, [loadPacks]);

  /** M3 智能分类（规则打标）：按文件名/标题预填产品/颜色/场景/平台/标签 */
  async function runSuggest(filename: string, title: string) {
    if (!filename && !title) return;
    try {
      const sp = new URLSearchParams();
      if (filename) sp.set('filename', filename);
      if (title) sp.set('title', title);
      const res = await fetch(`/api/console/content/assets/suggest?${sp.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.suggestion) return;
      const s = json.suggestion as Suggest;
      setForm((prev) => ({
        ...prev,
        product: prev.product || s.product,
        color: prev.color || s.color,
        scene: prev.scene || s.scene,
        platform: prev.platform || s.platform,
        tags: prev.tags || s.tags.join(' '),
      }));
      setSuggestNote(
        s.hits.length
          ? `智能预填命中：${s.hits.join('、')}（判定为${s.kind}），字段可继续修改`
          : '智能预填未命中关键词，请手动填写'
      );
    } catch {
      /* 预填失败不影响手动填写 */
    }
  }

  function toggleSelect(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function createPack() {
    if (!packName.trim()) {
      setNotice('素材包名称必填');
      return;
    }
    if (selected.length === 0) {
      setNotice('先勾选要打包的素材（在素材卡片顶部「加入素材包」）');
      return;
    }
    setBusy('pack');
    setNotice('');
    try {
      const res = await fetch('/api/console/content/asset-packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: packName.trim(),
          description: packDesc.trim() || null,
          assetIds: selected,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '创建素材包失败');
      setNotice(`素材包「${json.pack?.name ?? packName}」已保存（${selected.length} 个素材）`);
      setPackName('');
      setPackDesc('');
      setSelected([]);
      await loadPacks();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '创建素材包失败');
    } finally {
      setBusy('');
    }
  }

  async function removePack(id: string, name: string) {
    if (!window.confirm(`删除素材包「${name}」？素材本身不会被删除。`)) return;
    try {
      const res = await fetch(`/api/console/content/asset-packs/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '删除失败');
      setNotice(`已删除素材包「${name}」`);
      await loadPacks();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '删除失败');
    }
  }

  const loadEntries = useCallback(async () => {
    try {
      const res = await fetch('/api/console/content/entries?limit=200', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok) setEntries(json.entries ?? []);
    } catch {
      /* 挂载下拉拿不到不影响浏览 */
    }
  }, []);

  const openAsset = useCallback(
    async (a: Asset) => {
      setOpenId(a.id);
      setNotice('');
      setAttachTo('');
      setEdit({
        title: a.title,
        product: a.product ?? '',
        color: a.color ?? '',
        scene: a.scene ?? '',
        platform: a.platform ?? '',
        tags: (a.tags ?? []).join(' '),
        note: a.note ?? '',
      });
      try {
        const res = await fetch(`/api/console/content/assets/${a.id}/usage`, { cache: 'no-store' });
        const json = await res.json();
        setUsage(res.ok ? json.entries ?? [] : []);
      } catch {
        setUsage([]);
      }
      if (entries.length === 0) loadEntries();
    },
    [entries.length, loadEntries]
  );

  async function submitUpload() {
    if (!file) {
      setNotice('先选择要上传的文件');
      return;
    }
    setBusy('upload');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (form.title.trim()) fd.append('title', form.title.trim());
      if (form.product.trim()) fd.append('product', form.product.trim());
      if (form.color.trim()) fd.append('color', form.color.trim());
      if (form.scene.trim()) fd.append('scene', form.scene.trim());
      if (form.platform) fd.append('platform', form.platform);
      if (form.tags.trim()) fd.append('tags', form.tags.trim());
      if (form.note.trim()) fd.append('note', form.note.trim());

      const res = await fetch('/api/console/content/assets', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '上传失败');
      setNotice(`已上传：${json.asset?.title ?? ''}`);
      setFile(null);
      setForm({ ...form, title: '', tags: '', note: '' });
      const fileInput = document.getElementById('asset-file') as HTMLInputElement | null;
      if (fileInput) fileInput.value = '';
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '上传失败');
    } finally {
      setBusy('');
    }
  }

  async function submitUrl() {
    if (!form.url.trim() || !form.title.trim()) {
      setNotice('外链登记需要 url 与 title');
      return;
    }
    setBusy('url');
    setNotice('');
    try {
      const res = await fetch('/api/console/content/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title.trim(),
          url: form.url.trim(),
          product: form.product.trim() || null,
          color: form.color.trim() || null,
          scene: form.scene.trim() || null,
          platform: form.platform || null,
          tags: form.tags
            .split(/[\s,，]+/)
            .map((t) => t.trim().replace(/^#/, ''))
            .filter(Boolean),
          note: form.note.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '登记失败');
      setNotice(`已登记：${json.asset?.title ?? ''}`);
      setForm({ ...form, title: '', url: '', tags: '', note: '' });
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '登记失败');
    } finally {
      setBusy('');
    }
  }

  async function saveEdit() {
    if (!openId) return;
    setBusy('edit');
    setNotice('');
    try {
      const res = await fetch(`/api/console/content/assets/${openId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: edit.title.trim(),
          product: edit.product.trim() || null,
          color: edit.color.trim() || null,
          scene: edit.scene.trim() || null,
          platform: edit.platform || null,
          tags: edit.tags
            .split(/[\s,，]+/)
            .map((t) => t.trim().replace(/^#/, ''))
            .filter(Boolean),
          note: edit.note.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '保存失败');
      setNotice('素材信息已保存');
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy('');
    }
  }

  async function remove(id: string) {
    if (!window.confirm('删除素材会同时删掉上传的文件，确认删除？')) return;
    try {
      const res = await fetch(`/api/console/content/assets/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '删除失败');
      setNotice('已删除素材');
      if (openId === id) setOpenId(null);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '删除失败');
    }
  }

  async function attach() {
    if (!openId || !attachTo) {
      setNotice('选择要挂载的内容条目');
      return;
    }
    setBusy('attach');
    setNotice('');
    try {
      const dRes = await fetch(`/api/console/content/entries/${attachTo}`, { cache: 'no-store' });
      const dJson = await dRes.json();
      if (!dRes.ok) throw new Error(dJson.error || '读取条目失败');
      const cur: string[] = dJson.entry?.mediaIds ?? [];
      if (cur.includes(openId)) {
        setNotice('该条目已经引用过这个素材');
        return;
      }
      const next = [...cur, openId];
      const res = await fetch(`/api/console/content/entries/${attachTo}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaIds: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '挂载失败');
      setNotice('已把素材挂到该条目');
      const uRes = await fetch(`/api/console/content/assets/${openId}/usage`, { cache: 'no-store' });
      const uJson = await uRes.json();
      setUsage(uRes.ok ? uJson.entries ?? [] : []);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '挂载失败');
    } finally {
      setBusy('');
    }
  }

  async function copyUrl(a: Asset) {
    try {
      await navigator.clipboard.writeText(assetSrc(a));
      setNotice('素材地址已复制');
    } catch {
      setNotice('复制失败：浏览器未授权剪贴板');
    }
  }

  const opened = openId ? items.find((i) => i.id === openId) ?? null : null;

  return (
    <div className="space-y-6">
      {notice && (
        <p className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-xs text-gray-700">
          {notice}
        </p>
      )}

      {/* 新增素材 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-base font-semibold text-gray-900">新增素材</h4>
          <div className="flex gap-1 rounded-full border border-gray-200 p-1">
            {(
              [
                ['upload', '上传文件'],
                ['url', '外链登记'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMode(k)}
                className={`rounded-full px-4 py-1.5 text-xs transition-colors ${
                  mode === k ? 'bg-gray-900 text-white' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {mode === 'upload' ? (
            <label className="block">
              <span className="text-xs text-gray-500">文件（图片 / 视频 / PDF，≤20MB）</span>
              <input
                id="asset-file"
                type="file"
                accept="image/*,video/mp4,video/quicktime,video/webm,application/pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setFile(f);
                  if (f) void runSuggest(f.name, form.title);
                }}
                className="mt-1 block w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs file:mr-3 file:rounded-full file:border-0 file:bg-gray-900 file:px-3 file:py-1 file:text-xs file:text-white"
              />
            </label>
          ) : (
            <label className="block">
              <span className="text-xs text-gray-500">外链地址</span>
              <input
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://www.zjsifan.com/assets/…"
                className={FIELD}
              />
            </label>
          )}
          <label className="block">
            <span className="text-xs text-gray-500">标题{ mode === 'upload' ? '（可空，回退文件名）' : ''}</span>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="路耐冲锋衣 · 正面主图"
              className={FIELD}
            />
          </label>
          <label className="block">
            <span className="text-xs text-gray-500">标签（空格分隔）</span>
            <input
              value={form.tags}
              onChange={(e) => setForm({ ...form, tags: e.target.value })}
              placeholder="主图 冲锋衣 秋冬"
              className={FIELD}
            />
          </label>
          <label className="block">
            <span className="text-xs text-gray-500">产品</span>
            <input
              value={form.product}
              onChange={(e) => setForm({ ...form, product: e.target.value })}
              placeholder="路耐户外 / SKU"
              className={FIELD}
            />
          </label>
          <label className="block">
            <span className="text-xs text-gray-500">颜色</span>
            <input
              value={form.color}
              onChange={(e) => setForm({ ...form, color: e.target.value })}
              placeholder="黑 / 米白 / 军绿 / 藏青"
              className={FIELD}
            />
          </label>
          <label className="block">
            <span className="text-xs text-gray-500">场景</span>
            <input
              value={form.scene}
              onChange={(e) => setForm({ ...form, scene: e.target.value })}
              placeholder="通勤 / 徒步 / 门店"
              className={FIELD}
            />
          </label>
          <label className="block">
            <span className="text-xs text-gray-500">适用平台（可空）</span>
            <select
              value={form.platform}
              onChange={(e) => setForm({ ...form, platform: e.target.value })}
              className={FIELD}
            >
              <option value="">通用</option>
              {PLATFORMS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block md:col-span-2">
            <span className="text-xs text-gray-500">备注</span>
            <input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="拍摄说明 / 裁切要求"
              className={FIELD}
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={mode === 'upload' ? submitUpload : submitUrl}
            disabled={busy === 'upload' || busy === 'url'}
            className="rounded-full bg-gray-900 px-5 py-2 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-40"
          >
            {busy === 'upload' || busy === 'url'
              ? '提交中…'
              : mode === 'upload'
                ? '上传入库'
                : '登记外链'}
          </button>
          <button
            type="button"
            onClick={() => void runSuggest(file?.name ?? '', form.title)}
            className="rounded-full border border-gray-200 px-4 py-1.5 text-xs text-gray-700 transition-colors hover:border-gray-900"
          >
            智能预填分类
          </button>
          {suggestNote && <span className="text-[0.68rem] text-gray-500">{suggestNote}</span>}
        </div>
      </section>

      {/* M3 素材包 */}
      <section className="rounded-xl border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-semibold text-gray-900">素材包</h4>
            <p className="mt-1 text-xs text-gray-500">
              把同一组常用素材（如「路耐主图 9 张」）打成包，选中 {selected.length} 个素材后填入名称保存
            </p>
          </div>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => setSelected([])}
              className="text-xs text-gray-500 underline hover:text-gray-900"
            >
              清空已选（{selected.length}）
            </button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={packName}
            onChange={(e) => setPackName(e.target.value)}
            placeholder="素材包名称，如 路耐冲锋衣主图包"
            aria-label="素材包名称"
            className="min-w-[200px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900"
          />
          <input
            value={packDesc}
            onChange={(e) => setPackDesc(e.target.value)}
            placeholder="说明（可空）"
            aria-label="素材包说明"
            className="min-w-[160px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900"
          />
          <button
            type="button"
            onClick={createPack}
            disabled={busy === 'pack'}
            className="rounded-full bg-gray-900 px-5 py-2 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-40"
          >
            {busy === 'pack' ? '保存中…' : `存为素材包（${selected.length}）`}
          </button>
        </div>
        {packs.length === 0 ? (
          <p className="mt-4 text-xs text-gray-400">还没有素材包。在下方素材卡片勾选「加入素材包」后保存。</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {packs.map((p) => (
              <div key={p.id} className="rounded-lg border border-gray-100 bg-gray-50/60 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{p.name}</p>
                    <p className="text-[0.62rem] text-gray-400">
                      {p.assets.length} 个素材 · {fmtTime(p.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removePack(p.id, p.name)}
                    className="text-[0.65rem] text-gray-400 hover:text-red-600"
                  >
                    删除
                  </button>
                </div>
                {p.description && <p className="mt-1 text-xs text-gray-600">{p.description}</p>}
                <p className="mt-1.5 line-clamp-2 text-[0.65rem] text-gray-500">
                  {p.assets.map((x) => x.title).join('、')}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 检索 + 列表 */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-xl border border-gray-200 bg-white p-6">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="搜标题 / 备注 / 产品 / 场景 / 标签"
              className="min-w-[200px] flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900"
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-gray-900"
            >
              <option value="">全部类型</option>
              <option value="image">图片</option>
              <option value="video">视频</option>
              <option value="doc">文档</option>
            </select>
            <button
              type="button"
              onClick={load}
              className="rounded-full border border-gray-200 px-4 py-2 text-sm text-gray-700 transition-colors hover:border-gray-900"
            >
              搜
            </button>
          </div>
          <p className="mt-2 text-[0.68rem] text-gray-400">共 {total} 个素材</p>

          {loading && items.length === 0 && (
            <p className="mt-6 text-xs text-gray-400">加载中…</p>
          )}
          {error && <p className="mt-4 text-xs text-red-600">{error}</p>}
          {!loading && items.length === 0 && !error && (
            <p className="mt-6 rounded-lg border border-dashed border-gray-200 px-4 py-10 text-center text-xs text-gray-400">
              还没有素材。上传一张产品图，或登记一个外链地址开始。
            </p>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
            {items.map((a) => (
              <div
                key={a.id}
                role="button"
                tabIndex={0}
                onClick={() => openAsset(a)}
                onKeyDown={(e) => e.key === 'Enter' && openAsset(a)}
                className={`cursor-pointer overflow-hidden rounded-lg border transition-colors ${
                  openId === a.id ? 'border-gray-900' : 'border-gray-200 hover:border-gray-400'
                }`}
              >
                <label
                  className="flex items-center gap-1.5 border-b border-gray-100 px-2.5 py-1.5 text-[0.62rem] text-gray-500"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(a.id)}
                    onChange={() => toggleSelect(a.id)}
                    aria-label={`选择素材 ${a.title}`}
                  />
                  加入素材包
                </label>
                <div className="flex h-28 items-center justify-center overflow-hidden bg-gray-50">
                  {a.kind === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={assetSrc(a)} alt={a.title} className="h-full w-full object-cover" />
                  ) : a.kind === 'video' ? (
                    <video src={assetSrc(a)} className="h-full w-full object-cover" muted />
                  ) : (
                    <span className="text-3xl">📄</span>
                  )}
                </div>
                <div className="p-2.5">
                  <p className="line-clamp-1 text-xs font-medium text-gray-900">{a.title}</p>
                  <p className="mt-0.5 text-[0.62rem] text-gray-400">
                    {[a.product, a.color, a.scene].filter(Boolean).join(' · ') || '未分类'}
                    {a.sizeBytes ? ` · ${fmtSize(a.sizeBytes)}` : ''}
                  </p>
                  {(a.tags ?? []).length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {(a.tags ?? []).slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[0.55rem] text-gray-500"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 flex items-center gap-2 text-[0.62rem]">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyUrl(a);
                      }}
                      className="text-gray-500 underline hover:text-gray-900"
                    >
                      复制地址
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(a.id);
                      }}
                      className="text-gray-400 hover:text-red-600"
                    >
                      删除
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 详情 / 引用 */}
        <aside className="space-y-4">
          {!opened && (
            <div className="rounded-xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center text-xs text-gray-400">
              点左侧任意素材，查看 / 编辑分类、引用反查、挂载到内容条目
            </div>
          )}
          {opened && (
            <>
              <section className="rounded-xl border border-gray-200 bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-gray-900">素材信息</h4>
                  <button
                    type="button"
                    onClick={() => setOpenId(null)}
                    className="rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-600"
                  >
                    关闭
                  </button>
                </div>
                <div className="mt-3 overflow-hidden rounded-lg bg-gray-50">
                  {opened.kind === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={assetSrc(opened)}
                      alt={opened.title}
                      className="max-h-48 w-full object-contain"
                    />
                  ) : opened.kind === 'video' ? (
                    <video src={assetSrc(opened)} controls className="max-h-48 w-full" />
                  ) : (
                    <div className="flex h-24 items-center justify-center text-3xl">📄</div>
                  )}
                </div>
                <p className="mt-2 text-[0.62rem] text-gray-400">
                  {opened.kind} · {opened.mime ?? '外链'} · {fmtSize(opened.sizeBytes)} · 上传于{' '}
                  {fmtTime(opened.createdAt)}
                </p>

                <div className="mt-3 space-y-2">
                  <label className="block">
                    <span className="text-xs text-gray-500">标题</span>
                    <input
                      className={FIELD}
                      value={edit.title}
                      onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-xs text-gray-500">产品</span>
                      <input
                        className={FIELD}
                        value={edit.product}
                        onChange={(e) => setEdit({ ...edit, product: e.target.value })}
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-gray-500">颜色</span>
                      <input
                        className={FIELD}
                        value={edit.color}
                        onChange={(e) => setEdit({ ...edit, color: e.target.value })}
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-gray-500">场景</span>
                      <input
                        className={FIELD}
                        value={edit.scene}
                        onChange={(e) => setEdit({ ...edit, scene: e.target.value })}
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs text-gray-500">平台</span>
                      <select
                        className={FIELD}
                        value={edit.platform}
                        onChange={(e) => setEdit({ ...edit, platform: e.target.value })}
                      >
                        <option value="">通用</option>
                        {PLATFORMS.map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-xs text-gray-500">标签（空格分隔）</span>
                    <input
                      className={FIELD}
                      value={edit.tags}
                      onChange={(e) => setEdit({ ...edit, tags: e.target.value })}
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs text-gray-500">备注</span>
                    <input
                      className={FIELD}
                      value={edit.note}
                      onChange={(e) => setEdit({ ...edit, note: e.target.value })}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={saveEdit}
                  disabled={busy === 'edit'}
                  className="mt-3 w-full rounded-full bg-gray-900 px-4 py-2 text-sm text-white transition-opacity hover:opacity-85 disabled:opacity-40"
                >
                  {busy === 'edit' ? '保存中…' : '保存素材信息'}
                </button>
              </section>

              <section className="rounded-xl border border-gray-200 bg-white p-5">
                <h4 className="text-sm font-semibold text-gray-900">
                  引用反查
                  <span className="lunai-num ml-2 text-xs text-gray-400">{usage.length}</span>
                </h4>
                {usage.length === 0 ? (
                  <p className="mt-2 text-xs text-gray-400">还没有内容条目引用这个素材。</p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {usage.map((u) => (
                      <li key={u.id} className="rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2">
                        <p className="text-xs text-gray-800">
                          {platformLabel(u.platform)} ·{' '}
                          {ENTRY_STATUS_META[u.status as EntryStatus]?.label ?? u.status}
                        </p>
                        <p className="truncate text-[0.62rem] text-gray-500">
                          {u.title ?? u.masterTitle ?? '未命名'}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 border-t border-gray-100 pt-3">
                  <p className="text-xs text-gray-500">挂到内容条目</p>
                  <select
                    value={attachTo}
                    onChange={(e) => setAttachTo(e.target.value)}
                    className={FIELD}
                  >
                    <option value="">选择条目…</option>
                    {entries.map((e) => (
                      <option key={e.id} value={e.id}>
                        {platformLabel(e.platform)} · {e.title ?? e.masterTitle ?? '未命名'}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={attach}
                    disabled={busy === 'attach'}
                    className="mt-2 w-full rounded-full border border-gray-900 px-4 py-1.5 text-xs text-gray-900 transition-colors hover:bg-gray-900 hover:text-white disabled:opacity-40"
                  >
                    {busy === 'attach' ? '挂载中…' : '把这个素材挂到该条目'}
                  </button>
                </div>
              </section>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
