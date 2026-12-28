/**
 * M9 通知中心 · 纯函数层（通知类型定义 + 飞书自定义机器人推送）
 *
 * 飞书自定义机器人 webhook 推送（不依赖 appId / 租户安装）：
 *   POST {webhookUrl}
 *   body: { msg_type:'text', content:{ text }, timestamp?, sign? }
 * 配了签名校验（secret）时：sign = base64(HMAC-SHA256(key = `${ts}\n${secret}`, msg = ''))
 *
 * 安全约定：webhook 地址与签名密钥只存在中台配置里，接口返回时打码，
 * 前端不回显完整地址。
 */

import crypto from 'crypto';

export type NotifyKind =
  | 'due_reminder'
  | 'overdue'
  | 'publish_failed'
  | 'import_missing'
  | 'geo_alert'
  | 'geo_citation'
  | 'test';

export const NOTIFY_KIND_META: Record<NotifyKind, { label: string; level: 'info' | 'warn' | 'danger' }> = {
  due_reminder: { label: '到点提醒', level: 'warn' },
  overdue: { label: '过点未发', level: 'warn' },
  publish_failed: { label: '发布失败', level: 'danger' },
  import_missing: { label: '数据未导入', level: 'info' },
  geo_alert: { label: 'GEO 低分', level: 'danger' },
  geo_citation: { label: 'GEO 引用率异常', level: 'warn' },
  test: { label: '测试', level: 'info' },
};

export const NOTIFY_LEVEL_CLASS: Record<string, string> = {
  info: 'border-gray-200 bg-gray-50 text-gray-600',
  warn: 'border-amber-200 bg-amber-50 text-amber-700',
  danger: 'border-red-200 bg-red-50 text-red-700',
};

export interface FeishuConfig {
  webhookUrl: string;
  secret?: string;
}

export function parseFeishuConfig(raw: string | null | undefined): FeishuConfig | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as Partial<FeishuConfig>;
    if (typeof obj.webhookUrl !== 'string' || !/^https:\/\//.test(obj.webhookUrl)) return null;
    return {
      webhookUrl: obj.webhookUrl,
      secret: typeof obj.secret === 'string' && obj.secret.trim() ? obj.secret.trim() : undefined,
    };
  } catch {
    return null;
  }
}

/** webhook 打码：只留主机名与末尾 6 位 */
export function maskWebhookUrl(url: string): string {
  try {
    const u = new URL(url);
    const tail = u.pathname.slice(-6);
    return `${u.protocol}//${u.host}/…${tail}`;
  } catch {
    return '（已配置）';
  }
}

export function signFeishu(secret: string, timestampSec: number): string {
  const stringToSign = `${timestampSec}\n${secret}`;
  return crypto.createHmac('sha256', stringToSign).update('').digest('base64');
}

/** 推一条文本到飞书机器人；失败返回中文错误（不抛异常） */
export async function sendFeishuText(
  config: FeishuConfig,
  text: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const body: Record<string, unknown> = {
      msg_type: 'text',
      content: { text },
    };
    if (config.secret) {
      const ts = Math.floor(Date.now() / 1000);
      body.timestamp = String(ts);
      body.sign = signFeishu(config.secret, ts);
    }
    const res = await fetch(config.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json().catch(() => null)) as
      | { code?: number; msg?: string; StatusCode?: number }
      | null;
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    // 飞书成功返回 { code: 0 } 或旧版 { StatusCode: 0 }
    const code = json?.code ?? json?.StatusCode ?? 0;
    if (code !== 0) return { ok: false, error: `飞书返回 code=${code} ${json?.msg ?? ''}`.trim() };
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg.slice(0, 300) };
  }
}

/** 北京时间 HH:MM 展示 */
export function fmtBeijing(iso: string | null): string {
  if (!iso) return '未定时';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '未定时';
  const sh = new Date(d.getTime() + 8 * 3600_000);
  const mm = String(sh.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(sh.getUTCDate()).padStart(2, '0');
  const hh = String(sh.getUTCHours()).padStart(2, '0');
  const mi = String(sh.getUTCMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

export function consoleBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.zjsifan.com';
  return raw.replace(/\/+$/, '');
}

export function buildFeishuMessage(n: { kind: string; title: string; body?: string | null; link?: string | null }): string {
  const kind = NOTIFY_KIND_META[n.kind as NotifyKind]?.label ?? n.kind;
  const lines = [`【路耐内容中台 · ${kind}】${n.title}`];
  if (n.body) lines.push(n.body);
  if (n.link) lines.push(`→ ${consoleBaseUrl()}${n.link.startsWith('/') ? n.link : `/${n.link}`}`);
  return lines.join('\n');
}
