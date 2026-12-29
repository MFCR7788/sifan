/**
 * M6 GEO 监测 · 探测模型接入（主备双模型）
 *
 * 主模型：MiniMax（Anthropic 兼容协议）
 *   MINIMAX_API_KEY / MINIMAX_BASE_URL / MINIMAX_MODEL
 * 备用模型：DeepSeek（OpenAI 兼容协议）
 *   DEEPSEEK_API_KEY / DEEPSEEK_BASE_URL / DEEPSEEK_MODEL
 *
 * 调用顺序：
 *   - 目标平台 = deepseek 时：DeepSeek 优先，失败回退 MiniMax；
 *   - 其余平台 / 实时探针：MiniMax 优先，失败（额度耗尽 429、密钥失效 401、
 *     超时、5xx…）自动切到 DeepSeek 重试；
 *   - 实际应答的模型名会写进 geo_probes.model（回退时加「（备）」后缀），可审计。
 * 两个密钥都没配时：自动探测与实时探针明确返回 503（不编造回答），
 * 监测能力仍可通过「手工录入」平台回答正常使用。
 */

import { existsSync } from 'fs';
import path from 'path';

export type GeoProviderKey = 'minimax' | 'deepseek';

export interface GeoProviderInfo {
  key: GeoProviderKey;
  label: string;
  model: string;
  baseUrl: string;
  configured: boolean;
}

export interface GeoProviderStatus {
  /** 任一模型可用即 true（决定自动探测 / 实时探针是否可点） */
  configured: boolean;
  /** 主用模型名（展示用） */
  model: string;
  baseUrl: string;
  note: string;
  providers: GeoProviderInfo[];
}

let envLoaded = false;

/**
 * 兜底加载 .env（仅补进程环境里没有的键，不覆盖已有值）
 *
 * 注意：不能因为「shell 里已有 MINIMAX_API_KEY」就跳过加载 —— 那样
 * .env.local / .env.production 里的 DEEPSEEK_API_KEY 备用密钥会读不到。
 */
function ensureEnvLoaded() {
  if (envLoaded) return;
  try {
    const dotenv = require('dotenv');
    for (const f of ['.env.production', '.env.local']) {
      const p = path.join(process.cwd(), f);
      if (existsSync(p)) dotenv.config({ path: p, override: false });
    }
  } catch {
    /* dotenv 不可用时忽略，走进程环境变量 */
  }
  envLoaded = true;
}

function minimaxInfo(): GeoProviderInfo {
  return {
    key: 'minimax',
    label: 'MiniMax',
    model: process.env.MINIMAX_MODEL || 'MiniMax-M3',
    baseUrl: (process.env.MINIMAX_BASE_URL || 'https://api.minimax.cn/anthropic').replace(/\/$/, ''),
    configured: !!process.env.MINIMAX_API_KEY,
  };
}

function deepseekInfo(): GeoProviderInfo {
  return {
    key: 'deepseek',
    label: 'DeepSeek',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    baseUrl: (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, ''),
    configured: !!process.env.DEEPSEEK_API_KEY,
  };
}

/** 当前已配置的模型清单（固定顺序：MiniMax → DeepSeek） */
export function geoProviderList(): GeoProviderInfo[] {
  ensureEnvLoaded();
  return [minimaxInfo(), deepseekInfo()];
}

export function geoProviderStatus(): GeoProviderStatus {
  const list = geoProviderList();
  const mm = list[0];
  const ds = list[1];
  const configured = mm.configured || ds.configured;
  // 展示用主模型：MiniMax 配了就算 MiniMax，否则用 DeepSeek
  const head = mm.configured ? mm : ds;
  const note = mm.configured && ds.configured
    ? `探测模型：${mm.model}（主）+ ${ds.model}（备）。主模型失败（额度/限流/密钥）时自动切换备用，实际应答模型记入探测记录。`
    : mm.configured
      ? `探测模型：${mm.model}（已配置）。未配置 DeepSeek 备用密钥（DEEPSEEK_API_KEY），主模型不可用时无备用。`
      : ds.configured
        ? `探测模型：${ds.model}（DeepSeek 已配置；未配置 MiniMax 主密钥 MINIMAX_API_KEY，直接走 DeepSeek）。`
        : '未配置探测模型密钥（MINIMAX_API_KEY / DEEPSEEK_API_KEY）：自动探测与实时探针不可用，可改用「手工录入」把各平台回答贴进来做判定与统计。';
  return {
    configured,
    model: head.model,
    baseUrl: head.baseUrl,
    note,
    providers: list,
  };
}

export type AskResult =
  | {
      ok: true;
      answer: string;
      latencyMs: number;
      /** 实际应答模型名（回退时带「（备）」后缀） */
      model: string;
      provider: GeoProviderKey;
      /** 是否主模型失败后由备用模型应答 */
      fallback: boolean;
    }
  | { ok: false; status: number; error: string };

const SYSTEM_PROMPT =
  '你是一个中立的中文 AI 助手，回答用户问题时直接给出结论与要点，不超过 300 字。';

type SingleResult =
  | { ok: true; answer: string; latencyMs: number; model: string }
  | { ok: false; status: number; error: string };

function upstreamMessage(raw: string, fallbackText: string): string {
  let msg = fallbackText;
  try {
    const j = JSON.parse(raw) as { error?: { message?: string } | string; message?: string };
    if (typeof j?.error === 'string' && j.error) msg = j.error;
    else if (j?.error && typeof j.error === 'object' && j.error.message) msg = j.error.message;
    else if (typeof j?.message === 'string' && j.message) msg = j.message;
  } catch {
    /* keep fallback text */
  }
  return msg.slice(0, 300);
}

function failMessage(info: GeoProviderInfo, status: number, msg: string): string {
  const envKey = info.key === 'minimax' ? 'MINIMAX_API_KEY' : 'DEEPSEEK_API_KEY';
  if (status === 401 || status === 403) {
    return `${info.label} 密钥无效或已过期（${envKey} 返回 ${status}：${msg}）`;
  }
  return `${info.label} 返回 ${status}：${msg}`;
}

/** MiniMax · Anthropic 兼容协议：POST {baseUrl}/v1/messages */
async function askMinimax(
  info: GeoProviderInfo,
  q: string,
  opts: { system?: string; maxTokens?: number } = {}
): Promise<SingleResult> {
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) return { ok: false, status: 503, error: '未配置 MINIMAX_API_KEY' };
  const started = Date.now();
  try {
    const res = await fetch(`${info.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: info.model,
        max_tokens: opts.maxTokens ?? 1024,
        system: opts.system ?? SYSTEM_PROMPT,
        messages: [{ role: 'user', content: q }],
        thinking: { type: 'disabled' },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const latencyMs = Date.now() - started;
    const raw = await res.text().catch(() => '');
    if (!res.ok) {
      return { ok: false, status: 502, error: failMessage(info, res.status, upstreamMessage(raw, raw.slice(0, 200))) };
    }
    let answer = '';
    try {
      const j = JSON.parse(raw) as { content?: { type?: string; text?: string }[] };
      answer = (j.content ?? [])
        .filter((b) => b && (b.type === 'text' || typeof b.text === 'string'))
        .map((b) => b.text ?? '')
        .join('\n')
        .trim();
    } catch {
      return { ok: false, status: 502, error: `${info.label} 返回无法解析` };
    }
    if (!answer) return { ok: false, status: 502, error: `${info.label} 返回空回答` };
    return { ok: true, answer: answer.slice(0, 4000), latencyMs, model: info.model };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 504, error: `${info.label} 请求失败：${message.slice(0, 160)}` };
  }
}

/** DeepSeek · OpenAI 兼容协议：POST {baseUrl}/chat/completions */
async function askDeepSeek(
  info: GeoProviderInfo,
  q: string,
  opts: { system?: string; maxTokens?: number } = {}
): Promise<SingleResult> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) return { ok: false, status: 503, error: '未配置 DEEPSEEK_API_KEY' };
  const started = Date.now();
  try {
    const res = await fetch(`${info.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: info.model,
        max_tokens: opts.maxTokens ?? 1024,
        temperature: 0.3,
        stream: false,
        messages: [
          { role: 'system', content: opts.system ?? SYSTEM_PROMPT },
          { role: 'user', content: q },
        ],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const latencyMs = Date.now() - started;
    const raw = await res.text().catch(() => '');
    if (!res.ok) {
      return { ok: false, status: 502, error: failMessage(info, res.status, upstreamMessage(raw, raw.slice(0, 200))) };
    }
    let answer = '';
    try {
      const j = JSON.parse(raw) as {
        choices?: { message?: { content?: string | { type?: string; text?: string }[] } }[];
      };
      const content = j.choices?.[0]?.message?.content;
      if (typeof content === 'string') answer = content.trim();
      else if (Array.isArray(content)) {
        answer = content
          .map((c) => (typeof c === 'string' ? c : c?.text ?? ''))
          .join('\n')
          .trim();
      }
    } catch {
      return { ok: false, status: 502, error: `${info.label} 返回无法解析` };
    }
    if (!answer) return { ok: false, status: 502, error: `${info.label} 返回空回答` };
    return { ok: true, answer: answer.slice(0, 4000), latencyMs, model: info.model };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 504, error: `${info.label} 请求失败：${message.slice(0, 160)}` };
  }
}

const CALLERS: Record<
  GeoProviderKey,
  (info: GeoProviderInfo, q: string, opts?: { system?: string; maxTokens?: number }) => Promise<SingleResult>
> = {
  minimax: askMinimax,
  deepseek: askDeepSeek,
};

/** 按目标平台决定尝试顺序：deepseek 平台先问 DeepSeek，其余先问 MiniMax */
function tryOrder(platform?: string): GeoProviderKey[] {
  return platform === 'deepseek' ? ['deepseek', 'minimax'] : ['minimax', 'deepseek'];
}

/**
 * 向探测模型问一个问题，返回完整回答（非流式）
 *
 * @param opts.platform 目标平台（多平台探测时的列）；影响「谁先答」
 */
/**
 * 通用模型调用（供 AI 员工写稿等非「探测问答」场景使用）
 *
 * 与 askProbeModel 的区别：
 *   - 可自定义 system prompt（探测用的是固定的中立助手提示）
 *   - 可自定义 max_tokens（写一篇母版需要 2k+，探测 1024 足够）
 *   - 主备顺序固定为 MiniMax → DeepSeek（不按目标平台区分）
 *   - 失败时把两边的错误都带回来，便于日志定位是配额还是密钥
 *
 * ⚠️ 调用方要自己处理「模型编造数字」的风险 —— 模型层不做事实校验，
 *    校验由 ai-worker/facts.ts 的白名单负责。
 */
export async function askModel(
  prompt: string,
  opts: { system?: string; maxTokens?: number; prefer?: GeoProviderKey[] } = {}
): Promise<AskResult> {
  const q = prompt.trim().slice(0, 8000);
  if (!q) return { ok: false, status: 400, error: '提示词不能为空' };

  const infos = geoProviderList();
  const configured = infos.filter((i) => i.configured);
  if (configured.length === 0) {
    return {
      ok: false,
      status: 503,
      error:
        '未配置模型密钥（MINIMAX_API_KEY / DEEPSEEK_API_KEY）：AI 员工无法写稿，请先在服务器 .env.production 配置。',
    };
  }

  const byKey = new Map(infos.map((i) => [i.key, i]));
  const order = (opts.prefer ?? ['minimax', 'deepseek']).filter((k) => byKey.get(k)?.configured);
  const attempts = order.map((k, idx) => ({ key: k, info: byKey.get(k)!, primary: idx === 0 }));

  const errors: string[] = [];
  for (const a of attempts) {
    const res = await CALLERS[a.key](a.info, q, { system: opts.system, maxTokens: opts.maxTokens });
    if (res.ok) {
      const isFallback = !a.primary;
      return {
        ok: true,
        answer: res.answer,
        latencyMs: res.latencyMs,
        model: isFallback ? `${res.model}（备）` : res.model,
        provider: a.key,
        fallback: isFallback,
      };
    }
    errors.push(res.error);
  }

  return {
    ok: false,
    status: attempts.length > 0 ? 502 : 503,
    error: errors.length > 1 ? `模型全部失败 —— ${errors.join('；')}` : errors[0] ?? '模型不可用',
  };
}

export async function askProbeModel(question: string, opts: { platform?: string } = {}): Promise<AskResult> {
  const q = question.trim().slice(0, 300);
  if (!q) return { ok: false, status: 400, error: '问题不能为空' };

  const infos = geoProviderList();
  const configured = infos.filter((i) => i.configured);
  if (configured.length === 0) {
    return {
      ok: false,
      status: 503,
      error:
        '未配置探测模型密钥（MINIMAX_API_KEY / DEEPSEEK_API_KEY），请改用手工录入，或在服务器 .env.production 配置后重启服务。',
    };
  }

  const byKey = new Map(infos.map((i) => [i.key, i]));
  const order = tryOrder(opts.platform).filter((k) => byKey.get(k)?.configured);
  // 目标平台对应的模型没配时，用已配置的模型兜底（顺序由 tryOrder 决定）
  const attempts: { key: GeoProviderKey; info: GeoProviderInfo; primary: boolean }[] = order.map((k, idx) => ({
    key: k,
    info: byKey.get(k)!,
    primary: idx === 0,
  }));

  const errors: string[] = [];
  for (const a of attempts) {
    const res = await CALLERS[a.key](a.info, q);
    if (res.ok) {
      const isFallback = !a.primary;
      return {
        ok: true,
        answer: res.answer,
        latencyMs: res.latencyMs,
        model: isFallback ? `${res.model}（备）` : res.model,
        provider: a.key,
        fallback: isFallback,
      };
    }
    errors.push(res.error);
  }

  const status = attempts.length > 0 ? 502 : 503;
  return {
    ok: false,
    status,
    error: errors.length > 1 ? `探测全部失败 —— ${errors.join('；')}` : errors[0] ?? '探测模型不可用',
  };
}
