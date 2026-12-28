/**
 * 内容中台 · 入参校验（纯函数，无依赖，前后端可共用）
 *
 * 为什么手写而不用 zod：
 *   这里只有 3 个实体的字段校验，手写可以给出中文错误信息与「哪个字段错了」的定位，
 *   且避免 zod v4 API 与 drizzle-zod 的写法互相牵扯。校验失败统一返回
 *   { ok:false, message } —— 接口层直接包成 400。
 */

import { isPlatformKey } from './platforms';
import {
  MASTER_STATUS_META,
  ENTRY_STATUS_META,
  COUPON_TIER_META,
  type MasterStatus,
  type EntryStatus,
  type CouponTier,
} from './content-status';
import { isValidDateTime, isDateStr } from './content-dates';

export type Result<T> = { ok: true; data: T } | { ok: false; message: string };

/** 母版可写字段 */
export interface MasterInput {
  title?: string;
  hook?: string;
  keyData?: { label: string; value: string }[];
  scenarios?: string[];
  faqs?: { q: string; a: string }[];
  brandAnchors?: string[];
  body?: string;
  topicId?: string | null;
  productSku?: string | null;
  status?: MasterStatus;
}

/** 条目可写字段 */
export interface EntryInput {
  masterId?: string;
  platform?: string;
  title?: string | null;
  body?: string | null;
  hashtags?: string[];
  mediaIds?: string[];
  couponTier?: CouponTier | null;
  status?: EntryStatus;
  plannedAt?: string | null;
  ownerId?: string | null;
  notes?: string | null;
  publishedUrl?: string | null;
  publishedAt?: string | null;
}

export interface TopicInput {
  weekStart?: string | null;
  title?: string;
  angle?: string | null;
  mainProduct?: string | null;
  couponTier?: string | null;
  isActive?: boolean;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** 取字符串字段：空串视为 null（便于清空可选字段） */
function readOptString(
  src: Record<string, unknown>,
  key: string,
  errs: string[],
  max: number
): string | null | undefined {
  if (!(key in src)) return undefined;
  const v = src[key];
  if (v === null || v === '') return null;
  if (typeof v !== 'string') {
    errs.push(`${key} 必须是字符串`);
    return undefined;
  }
  const t = v.trim();
  if (t.length > max) {
    errs.push(`${key} 长度超过 ${max} 字`);
    return undefined;
  }
  return t || null;
}

function readStringList(
  src: Record<string, unknown>,
  key: string,
  errs: string[],
  maxItems = 30
): string[] | undefined {
  if (!(key in src)) return undefined;
  const v = src[key];
  if (v === null) return [];
  if (!Array.isArray(v)) {
    errs.push(`${key} 必须是字符串数组`);
    return undefined;
  }
  if (v.length > maxItems) {
    errs.push(`${key} 最多 ${maxItems} 项`);
    return undefined;
  }
  const out: string[] = [];
  for (const it of v) {
    if (typeof it !== 'string') {
      errs.push(`${key} 必须全部是字符串`);
      return undefined;
    }
    const t = it.trim().replace(/^#/, '');
    if (t) out.push(t.slice(0, 60));
  }
  return out;
}

/** ── 母版 ─────────────────────────────────────────────── */
export function validateMaster(
  raw: unknown,
  opts: { partial: boolean }
): Result<MasterInput> {
  if (!isPlainObject(raw)) return { ok: false, message: '请求体必须是对象' };
  const errs: string[] = [];
  const out: MasterInput = {};

  // title：创建必填
  if ('title' in raw) {
    if (typeof raw.title !== 'string' || !raw.title.trim()) {
      errs.push('title 不能为空');
    } else if (raw.title.trim().length > 200) {
      errs.push('title 不能超过 200 字');
    } else {
      out.title = raw.title.trim();
    }
  } else if (!opts.partial) {
    errs.push('title 必填');
  }

  const hook = readOptString(raw, 'hook', errs, 400);
  if (hook !== undefined) out.hook = hook ?? '';
  const body = readOptString(raw, 'body', errs, 200_000);
  if (body !== undefined) out.body = body ?? '';

  if ('keyData' in raw) {
    const v = raw.keyData;
    if (v === null) out.keyData = [];
    else if (!Array.isArray(v)) errs.push('keyData 必须是数组');
    else {
      const items: { label: string; value: string }[] = [];
      for (const it of v) {
        if (!isPlainObject(it)) {
          errs.push('keyData 每一项须为 {label,value}');
          break;
        }
        const label = typeof it.label === 'string' ? it.label.trim() : '';
        const value = typeof it.value === 'string' ? it.value.trim() : '';
        if (label || value) items.push({ label: label.slice(0, 60), value: value.slice(0, 200) });
      }
      if (items.length > 12) errs.push('keyData 最多 12 条');
      out.keyData = items;
    }
  }

  if ('faqs' in raw) {
    const v = raw.faqs;
    if (v === null) out.faqs = [];
    else if (!Array.isArray(v)) errs.push('faqs 必须是数组');
    else {
      const items: { q: string; a: string }[] = [];
      for (const it of v) {
        if (!isPlainObject(it)) {
          errs.push('faqs 每一项须为 {q,a}');
          break;
        }
        const q = typeof it.q === 'string' ? it.q.trim() : '';
        const a = typeof it.a === 'string' ? it.a.trim() : '';
        if (q || a) items.push({ q: q.slice(0, 200), a: a.slice(0, 1000) });
      }
      if (items.length > 20) errs.push('faqs 最多 20 条');
      out.faqs = items;
    }
  }

  const scenarios = readStringList(raw, 'scenarios', errs);
  if (scenarios !== undefined) out.scenarios = scenarios;
  const brandAnchors = readStringList(raw, 'brandAnchors', errs);
  if (brandAnchors !== undefined) out.brandAnchors = brandAnchors;

  if ('topicId' in raw) {
    if (raw.topicId === null || raw.topicId === '') out.topicId = null;
    else if (typeof raw.topicId === 'string') out.topicId = raw.topicId;
    else errs.push('topicId 必须是字符串');
  }
  const sku = readOptString(raw, 'productSku', errs, 64);
  if (sku !== undefined) out.productSku = sku;

  if ('status' in raw && raw.status !== undefined) {
    if (typeof raw.status !== 'string' || !(raw.status in MASTER_STATUS_META)) {
      errs.push(`status 只能是 ${Object.keys(MASTER_STATUS_META).join(' / ')}`);
    } else {
      out.status = raw.status as MasterStatus;
    }
  }

  if (errs.length) return { ok: false, message: errs.join('；') };
  return { ok: true, data: out };
}

/** ── 内容条目 ─────────────────────────────────────────── */
export function validateEntry(
  raw: unknown,
  opts: { partial: boolean }
): Result<EntryInput> {
  if (!isPlainObject(raw)) return { ok: false, message: '请求体必须是对象' };
  const errs: string[] = [];
  const out: EntryInput = {};

  if ('masterId' in raw && raw.masterId !== undefined) {
    if (typeof raw.masterId !== 'string' || !raw.masterId.trim()) errs.push('masterId 必须是非空字符串');
    else out.masterId = raw.masterId.trim();
  } else if (!opts.partial) {
    errs.push('masterId 必填');
  }

  if ('platform' in raw && raw.platform !== undefined) {
    if (typeof raw.platform !== 'string' || !isPlatformKey(raw.platform)) {
      errs.push('platform 不是已注册的平台键');
    } else {
      out.platform = raw.platform;
    }
  } else if (!opts.partial) {
    errs.push('platform 必填');
  }

  const title = readOptString(raw, 'title', errs, 200);
  if (title !== undefined) out.title = title;
  const body = readOptString(raw, 'body', errs, 100_000);
  if (body !== undefined) out.body = body;
  const notes = readOptString(raw, 'notes', errs, 2000);
  if (notes !== undefined) out.notes = notes;
  const publishedUrl = readOptString(raw, 'publishedUrl', errs, 500);
  if (publishedUrl !== undefined) out.publishedUrl = publishedUrl;

  const hashtags = readStringList(raw, 'hashtags', errs, 20);
  if (hashtags !== undefined) out.hashtags = hashtags;
  const mediaIds = readStringList(raw, 'mediaIds', errs, 50);
  if (mediaIds !== undefined) out.mediaIds = mediaIds;

  if ('couponTier' in raw) {
    if (raw.couponTier === null || raw.couponTier === '') out.couponTier = null;
    else if (typeof raw.couponTier === 'string' && raw.couponTier in COUPON_TIER_META) {
      out.couponTier = raw.couponTier as CouponTier;
    } else errs.push(`couponTier 只能是 ${Object.keys(COUPON_TIER_META).join(' / ')}`);
  }

  if ('status' in raw && raw.status !== undefined) {
    if (typeof raw.status !== 'string' || !(raw.status in ENTRY_STATUS_META)) {
      errs.push(`status 只能是 ${Object.keys(ENTRY_STATUS_META).join(' / ')}`);
    } else {
      out.status = raw.status as EntryStatus;
    }
  }

  if ('plannedAt' in raw) {
    if (raw.plannedAt === null || raw.plannedAt === '') out.plannedAt = null;
    else if (!isValidDateTime(raw.plannedAt)) errs.push('plannedAt 不是合法时间');
    else out.plannedAt = new Date(raw.plannedAt).toISOString();
  }

  if ('publishedAt' in raw) {
    if (raw.publishedAt === null || raw.publishedAt === '') out.publishedAt = null;
    else if (!isValidDateTime(raw.publishedAt)) errs.push('publishedAt 不是合法时间');
    else out.publishedAt = new Date(raw.publishedAt).toISOString();
  }

  if ('ownerId' in raw) {
    if (raw.ownerId === null || raw.ownerId === '') out.ownerId = null;
    else if (typeof raw.ownerId === 'string') out.ownerId = raw.ownerId.trim();
    else errs.push('ownerId 必须是字符串');
  }

  if (errs.length) return { ok: false, message: errs.join('；') };
  return { ok: true, data: out };
}

/** ── 周主题 ───────────────────────────────────────────── */
export function validateTopic(
  raw: unknown,
  opts: { partial: boolean }
): Result<TopicInput> {
  if (!isPlainObject(raw)) return { ok: false, message: '请求体必须是对象' };
  const errs: string[] = [];
  const out: TopicInput = {};

  if ('weekStart' in raw) {
    if (raw.weekStart === null || raw.weekStart === '') out.weekStart = null;
    else if (!isDateStr(raw.weekStart)) errs.push('weekStart 须为 YYYY-MM-DD');
    else out.weekStart = raw.weekStart;
  } else if (!opts.partial) {
    // 允许不绑定周
    out.weekStart = null;
  }

  if ('title' in raw) {
    if (typeof raw.title !== 'string' || !raw.title.trim()) errs.push('title 不能为空');
    else if (raw.title.trim().length > 128) errs.push('title 不能超过 128 字');
    else out.title = raw.title.trim();
  } else if (!opts.partial) {
    errs.push('title 必填');
  }

  const angle = readOptString(raw, 'angle', errs, 1000);
  if (angle !== undefined) out.angle = angle;
  const mainProduct = readOptString(raw, 'mainProduct', errs, 128);
  if (mainProduct !== undefined) out.mainProduct = mainProduct;
  const couponTier = readOptString(raw, 'couponTier', errs, 32);
  if (couponTier !== undefined) out.couponTier = couponTier;

  if ('isActive' in raw) {
    if (typeof raw.isActive !== 'boolean') errs.push('isActive 必须是布尔值');
    else out.isActive = raw.isActive;
  }

  if (errs.length) return { ok: false, message: errs.join('；') };
  return { ok: true, data: out };
}
