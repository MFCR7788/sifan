/**
 * M10 客户裂变 · 纯函数
 *
 * 链路：已发布内容 / 落地页 → 生成带渠道与来源参数的短链 /r/<code>
 *       → 客户扫码或点开 → 302 到目标页（附 utm_*）→ 记一条访问事件
 *       → 看板按短链 / 渠道汇总「访问 / 独立访客 / 近 7 天」
 *
 * 短链码：6 位小写字母数字，去掉易混字符（0/o/1/l/i），碰撞由 repo 层重试处理。
 */

export type ReferralChannel = 'staff' | 'customer' | 'store' | 'material';

export const REFERRAL_CHANNELS: {
  key: ReferralChannel;
  label: string;
  desc: string;
  utmMedium: string;
}[] = [
  { key: 'staff', label: '员工转发', desc: '客服 / 店长个人微信、朋友圈', utmMedium: 'staff_share' },
  { key: 'customer', label: '客户转介绍', desc: '老客分享给朋友', utmMedium: 'customer_referral' },
  { key: 'store', label: '门店物料', desc: '台卡、海报、试衣间贴纸', utmMedium: 'store_offline' },
  { key: 'material', label: '平台内容', desc: '抖音 / 小红书 / 公众号评论区或主页', utmMedium: 'content_comment' },
];

const CHANNEL_MAP = new Map(REFERRAL_CHANNELS.map((c) => [c.key, c]));

export function channelMeta(key: string | null | undefined) {
  return CHANNEL_MAP.get((key || 'staff') as ReferralChannel) ?? REFERRAL_CHANNELS[0];
}

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function randomCode(len = 6): string {
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

export function normalizeCode(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
}

export function siteBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.zjsifan.com').replace(/\/+$/, '');
}

export function shortLinkUrl(code: string): string {
  return `${siteBaseUrl()}/r/${code}`;
}

/** 校验目标地址：必须是 http(s)，最长 500 */
export function validateTargetUrl(raw: unknown):
  | { ok: true; url: string }
  | { ok: false; message: string } {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return { ok: false, message: '目标链接必填' };
  if (s.length > 500) return { ok: false, message: '目标链接不超过 500 字' };
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return { ok: false, message: '目标链接不是合法 URL（需以 https:// 开头）' };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    return { ok: false, message: '目标链接只支持 http / https' };
  }
  return { ok: true, url: u.toString() };
}

/**
 * 给目标地址补 utm_* 参数（保留原 query，不覆盖已有的 utm_source）
 *   utm_source = lunai-referral
 *   utm_medium = 渠道的 utmMedium
 *   utm_campaign = 短链码
 *   utm_content = 平台键（可选）
 */
export function withUtm(targetUrl: string, code: string, channel: string | null | undefined, platform?: string | null): string {
  try {
    const u = new URL(targetUrl);
    const meta = channelMeta(channel);
    if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source', 'lunai-referral');
    if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', meta.utmMedium);
    if (!u.searchParams.has('utm_campaign')) u.searchParams.set('utm_campaign', code);
    if (platform && !u.searchParams.has('utm_content')) u.searchParams.set('utm_content', platform);
    return u.toString();
  } catch {
    return targetUrl;
  }
}

/** 访客指纹：IP + UA 的稳定 hash（不落明文 IP） */
export function visitorFingerprint(ip: string | null, ua: string | null): string {
  const raw = `${ip || 'unknown'}|${(ua || '').slice(0, 200)}`;
  // FNV-1a 32bit ×2 拼成 16 位十六进制，够用于「独立访客」去重
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < raw.length; i += 1) {
    const c = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export interface ReferralStatRow {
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
}

export interface ReferralSummary {
  linkCount: number;
  totalVisits: number;
  totalUnique: number;
  visits7d: number;
  byChannel: { channel: string; label: string; visits: number; links: number }[];
}
