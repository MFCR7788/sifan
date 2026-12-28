import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { requireOps } from '@/lib/api-auth';
import {
  ALLOWED_UPLOAD_MIME,
  MAX_UPLOAD_BYTES,
  assetStorageDir,
  kindOfMime,
  validateAsset,
  type AssetKind,
} from '@/lib/console/assets';
import { listAssets, createAsset } from '@/lib/console/assets-repo';

/**
 * M3 素材库 · 列表 / 新增
 *
 *   GET  /api/console/content/assets?q=&kind=&product=&platform=&tag=&limit=&offset=
 *   POST /api/console/content/assets  （两种写法）
 *        a) multipart/form-data: file + title? + product? + color? + scene? + platform? + tags? + note?
 *           → 文件落盘 uploads/assets/<id>.<ext>，url 留空，读 /assets/:id/file
 *        b) application/json: { title, url, kind?, ... }  → 外链登记
 */

export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const sp = request.nextUrl.searchParams;
  try {
    const data = await listAssets({
      q: sp.get('q') ?? undefined,
      kind: sp.get('kind') ?? undefined,
      product: sp.get('product') ?? undefined,
      platform: sp.get('platform') ?? undefined,
      tag: sp.get('tag') ?? undefined,
      limit: Number(sp.get('limit') ?? 60) || 60,
      offset: Number(sp.get('offset') ?? 0) || 0,
    });
    return NextResponse.json(data);
  } catch (err) {
    console.error('[content/assets] 查询失败', err);
    return NextResponse.json({ error: '查询素材失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const contentType = request.headers.get('content-type') ?? '';

  // ── 分支 A：文件上传（multipart） ──────────────────────
  if (contentType.includes('multipart/form-data')) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json({ error: '表单数据解析失败' }, { status: 400 });
    }
    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: '缺少 file 文件字段' }, { status: 400 });
    }
    const ext = ALLOWED_UPLOAD_MIME[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: `不支持的文件类型：${file.type || '未知'}（仅支持图片 / mp4 / mov / webm / pdf）` },
        { status: 400 }
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: '文件超过 20MB 上限，请压缩或改用外链登记' }, { status: 400 });
    }

    const title = (form.get('title') as string | null)?.trim() || file.name.replace(/\.[^.]+$/, '');
    if (!title) return NextResponse.json({ error: 'title 必填（未填时回退文件名）' }, { status: 400 });

    const kindRaw = (form.get('kind') as string | null)?.trim();
    const kind: AssetKind | undefined =
      kindRaw === 'image' || kindRaw === 'video' || kindRaw === 'doc' ? kindRaw : undefined;

    const tagsRaw = (form.get('tags') as string | null) ?? '';
    const tags = tagsRaw
      .split(/[\s,，]+/)
      .map((t) => t.trim().replace(/^#/, '').slice(0, 30))
      .filter(Boolean)
      .slice(0, 30);

    const parsed = validateAsset(
      {
        title,
        kind: kind ?? kindOfMime(file.type),
        // 上传分支没有外链：显式传 url:null，否则校验会要求外链登记必填 url
        url: null,
        product: (form.get('product') as string | null) || null,
        color: (form.get('color') as string | null) || null,
        scene: (form.get('scene') as string | null) || null,
        platform: (form.get('platform') as string | null) || null,
        tags,
        note: (form.get('note') as string | null) || null,
      },
      { partial: false }
    );
    if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

    const id = randomUUID();
    const storageKey = `${id}.${ext}`;
    const dir = assetStorageDir();
    const filePath = path.join(dir, storageKey);
    try {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(filePath, Buffer.from(await file.arrayBuffer()));
      const asset = await createAsset(
        {
          ...parsed.data,
          title: parsed.data.title as string,
          storageKey,
          mime: file.type,
          sizeBytes: file.size,
          url: null,
        },
        guard.user.id
      );
      return NextResponse.json({ asset }, { status: 201 });
    } catch (err) {
      // 落盘成功但写库失败时清掉孤儿文件
      await fs.unlink(filePath).catch(() => {});
      console.error('[content/assets] 上传失败', err);
      return NextResponse.json({ error: '上传素材失败' }, { status: 500 });
    }
  }

  // ── 分支 B：外链登记（JSON） ───────────────────────────
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: '请求体必须是 JSON 或 multipart/form-data' }, { status: 400 });
  }
  const parsed = validateAsset(raw, { partial: false });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });
  if (!parsed.data.url) return NextResponse.json({ error: '外链登记需要 url' }, { status: 400 });

  try {
    const asset = await createAsset(
      { ...parsed.data, title: parsed.data.title as string, kind: parsed.data.kind ?? 'image' },
      guard.user.id
    );
    return NextResponse.json({ asset }, { status: 201 });
  } catch (err) {
    console.error('[content/assets] 登记失败', err);
    return NextResponse.json({ error: '登记素材失败' }, { status: 500 });
  }
}
