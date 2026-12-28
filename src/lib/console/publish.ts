/**
 * 内容中台 · M4 发布闸门 纯函数（校验 / 发布包文本 / 发布入口解析）
 *
 * 闸门的边界（刻意不做的事）：
 *   - 不存任何平台密码 / Cookie / Token：平台账号只登记「账号 ID + 后台 URL」，
 *     真正的发布动作由人跳到平台后台完成。
 *   - 不自动发帖：中台只做「到点提醒 + 一键复制文案 + 打开发布页 + 状态推进」。
 *   - 30 分钟提醒在前端做（页面每 30 秒刷新一次闸门队列）；
 *     飞书推送要等 M9 通知中心接上调度。
 */

import { isPlatformKey, getPlatform, platformLabel } from './platforms';

export interface AccountInput {
  platform?: string;
  label?: string;
  accountId?: string | null;
  publishUrl?: string | null;
  isDefault?: boolean;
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

/** 平台账号入参校验（partial=true 用于 PATCH） */
export function validateAccount(raw: unknown, opts: { partial: boolean }): Result<AccountInput> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, message: '请求体必须是对象' };
  }
  const src = raw as Record<string, unknown>;
  const errs: string[] = [];
  const out: AccountInput = {};

  if ('platform' in src) {
    if (typeof src.platform !== 'string' || !isPlatformKey(src.platform)) {
      errs.push('platform 不是已注册的平台键');
    } else out.platform = src.platform;
  } else if (!opts.partial) {
    errs.push('platform 必填');
  }

  if ('label' in src) {
    if (typeof src.label !== 'string' || !src.label.trim()) errs.push('label 不能为空');
    else if (src.label.trim().length > 100) errs.push('label 不能超过 100 字');
    else out.label = src.label.trim();
  } else if (!opts.partial) {
    errs.push('label 必填');
  }

  if ('accountId' in src) {
    if (src.accountId === null || src.accountId === '') out.accountId = null;
    else if (typeof src.accountId !== 'string') errs.push('accountId 必须是字符串');
    else out.accountId = src.accountId.trim().slice(0, 120) || null;
  }

  if ('publishUrl' in src) {
    if (src.publishUrl === null || src.publishUrl === '') out.publishUrl = null;
    else if (typeof src.publishUrl !== 'string' || !isHttpUrl(src.publishUrl.trim())) {
      errs.push('publishUrl 必须是 http(s) 链接');
    } else out.publishUrl = src.publishUrl.trim().slice(0, 500);
  }

  if ('isDefault' in src) {
    if (typeof src.isDefault !== 'boolean') errs.push('isDefault 必须是布尔值');
    else out.isDefault = src.isDefault;
  }

  if ('note' in src) {
    if (src.note === null || src.note === '') out.note = null;
    else if (typeof src.note !== 'string') errs.push('note 必须是字符串');
    else out.note = src.note.trim().slice(0, 500) || null;
  }

  if (errs.length) return { ok: false, message: errs.join('；') };
  return { ok: true, data: out };
}

/** 北京时间 MM-DD HH:mm */
export function fmtShanghai(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

/**
 * 发布包文本（PublishKit）：一键复制到平台后台，再人工发布。
 * 顺序：标题 → 正文 → 标签，标签带 # 号；各平台字数上限只提示不改写（同 M2 原则）。
 */
export function buildKitText(input: {
  platform: string;
  plannedAt: string | null;
  title: string;
  body: string;
  hashtags: string[];
}): string {
  const lines: string[] = [];
  lines.push(`【${platformLabel(input.platform)}${input.plannedAt ? ' · ' + fmtShanghai(input.plannedAt) : ''}】`);
  lines.push(input.title.trim());
  if (input.body.trim()) {
    lines.push('');
    lines.push(input.body.trim());
  }
  if (input.hashtags.length > 0) {
    lines.push('');
    lines.push(input.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' '));
  }
  return lines.join('\n');
}

/** 该条目跳转哪个发布页：账号自定义 URL > 平台默认 URL */
export function resolvePublishUrl(
  platform: string,
  accountPublishUrl?: string | null
): string | null {
  if (accountPublishUrl) return accountPublishUrl;
  return getPlatform(platform)?.publishUrl ?? null;
}

/** 无网页入口时的提示语 */
export function publishNoteOf(platform: string): string | null {
  return getPlatform(platform)?.publishNote ?? null;
}
