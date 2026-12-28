/**
 * 内容中台 · M3 素材库 纯函数与常量（校验 / 存储路径 / 类型判定）
 *
 * 存储策略：上传文件落盘到 <cwd>/uploads/assets/<id>.<ext>，
 * 由 /api/console/content/assets/:id/file 读取返回。
 * 选择落盘而不是对象存储的原因：生产机没有 COZE_BUCKET 凭证，
 * 且部署脚本只覆盖 .next 与 public，uploads/ 目录在多次部署间保持不变。
 *
 * ⚠️ 上传目录在 .gitignore 里排除；本地开发上传的文件不会进仓库。
 */

import path from 'path';
import { isPlatformKey } from './platforms';

/** 上传大小上限：20MB（图片 / 短视频足够，再大请走外链） */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export const ALLOWED_UPLOAD_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
};

export type AssetKind = 'image' | 'video' | 'doc';

export function kindOfMime(mime: string): AssetKind {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  return 'doc';
}

export function isAssetKind(v: unknown): v is AssetKind {
  return v === 'image' || v === 'video' || v === 'doc';
}

/** 上传文件落盘目录（可用 ASSET_UPLOAD_DIR 覆盖） */
export function assetStorageDir(): string {
  return process.env.ASSET_UPLOAD_DIR || path.join(process.cwd(), 'uploads', 'assets');
}

/** storageKey 白名单校验：<uuid>.<ext>，防目录穿越 */
export function isSafeStorageKey(key: string): boolean {
  return /^[a-zA-Z0-9-]{8,64}\.[a-z0-9]{2,5}$/.test(key);
}

export interface AssetInput {
  title?: string;
  kind?: AssetKind;
  url?: string | null;
  product?: string | null;
  color?: string | null;
  scene?: string | null;
  platform?: string | null;
  tags?: string[];
  note?: string | null;
}

function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export type Result<T> = { ok: true; data: T } | { ok: false; message: string };

/** 素材元数据校验（JSON 登记 / PATCH 都用这一套） */
export function validateAsset(raw: unknown, opts: { partial: boolean }): Result<AssetInput> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, message: '请求体必须是对象' };
  }
  const src = raw as Record<string, unknown>;
  const errs: string[] = [];
  const out: AssetInput = {};

  if ('title' in src) {
    if (typeof src.title !== 'string' || !src.title.trim()) errs.push('title 不能为空');
    else if (src.title.trim().length > 200) errs.push('title 不能超过 200 字');
    else out.title = src.title.trim();
  } else if (!opts.partial) {
    errs.push('title 必填');
  }

  if ('kind' in src) {
    if (!isAssetKind(src.kind)) errs.push('kind 只能是 image / video / doc');
    else out.kind = src.kind;
  }

  if ('url' in src) {
    if (src.url === null || src.url === '') out.url = null;
    else if (typeof src.url !== 'string' || !isHttpUrl(src.url.trim())) {
      errs.push('url 必须是 http(s) 链接');
    } else out.url = src.url.trim().slice(0, 1000);
  } else if (!opts.partial) {
    errs.push('外链登记需要 url');
  }

  for (const [key, max] of [
    ['product', 64],
    ['color', 32],
    ['scene', 64],
  ] as const) {
    if (key in src) {
      const v = src[key];
      if (v === null || v === '') out[key] = null;
      else if (typeof v !== 'string') errs.push(`${key} 必须是字符串`);
      else out[key] = v.trim().slice(0, max) || null;
    }
  }

  if ('platform' in src) {
    const v = src.platform;
    if (v === null || v === '') out.platform = null;
    else if (typeof v !== 'string' || !isPlatformKey(v)) errs.push('platform 不是已注册的平台键');
    else out.platform = v;
  }

  if ('tags' in src) {
    const v = src.tags;
    if (v === null) out.tags = [];
    else if (!Array.isArray(v)) errs.push('tags 必须是字符串数组');
    else {
      const tags: string[] = [];
      for (const it of v) {
        if (typeof it !== 'string') {
          errs.push('tags 必须全部是字符串');
          break;
        }
        const t = it.trim().replace(/^#/, '').slice(0, 30);
        if (t && !tags.includes(t)) tags.push(t);
      }
      if (tags.length > 30) errs.push('tags 最多 30 个');
      out.tags = tags;
    }
  }

  if ('note' in src) {
    if (src.note === null || src.note === '') out.note = null;
    else if (typeof src.note !== 'string') errs.push('note 必须是字符串');
    else out.note = src.note.trim().slice(0, 1000) || null;
  }

  if (errs.length) return { ok: false, message: errs.join('；') };
  return { ok: true, data: out };
}
