/**
 * M6 GEO 监测 · 探测模型接入
 *
 * 复用官网 AI 助手的同一套 MiniMax（Anthropic 兼容协议）凭据：
 *   MINIMAX_API_KEY / MINIMAX_BASE_URL / MINIMAX_MODEL
 * 未配置密钥时：自动探测与实时探针明确返回 503（不编造回答），
 * 监测能力仍可通过「手工录入」平台回答正常使用。
 */

import { existsSync } from 'fs';
import path from 'path';

export interface GeoProviderStatus {
  configured: boolean;
  model: string;
  baseUrl: string;
  note: string;
}

let envLoaded = false;

function ensureEnvLoaded() {
  if (envLoaded || process.env.MINIMAX_API_KEY) {
    envLoaded = true;
    return;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const dotenv = require('dotenv');
    for (const f of ['.env.production', '.env.local']) {
      const p = path.join(process.cwd(), f);
      if (existsSync(p)) dotenv.config({ path: p });
    }
  } catch {
    /* dotenv 不可用时忽略，走进程环境变量 */
  }
  envLoaded = true;
}

function modelName(): string {
  return process.env.MINIMAX_MODEL || 'MiniMax-M3';
}

function baseUrl(): string {
  return (process.env.MINIMAX_BASE_URL || 'https://api.minimax.cn/anthropic').replace(/\/$/, '');
}

export function geoProviderStatus(): GeoProviderStatus {
  ensureEnvLoaded();
  const configured = !!process.env.MINIMAX_API_KEY;
  return {
    configured,
    model: modelName(),
    baseUrl: baseUrl(),
    note: configured
      ? `已配置探测模型：${modelName()}`
      : '未配置模型密钥（MINIMAX_API_KEY）：自动探测与实时探针不可用，可改用「手工录入」把各平台回答贴进来做判定与统计。',
  };
}

export type AskResult =
  | { ok: true; answer: string; latencyMs: number; model: string }
  | { ok: false; status: number; error: string };

/** 向探测模型问一个问题，返回完整回答（非流式） */
export async function askProbeModel(question: string): Promise<AskResult> {
  ensureEnvLoaded();
  const apiKey = process.env.MINIMAX_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: '未配置探测模型密钥（MINIMAX_API_KEY），请改用手工录入，或在服务器 .env.production 配置后重启服务。',
    };
  }
  const q = question.trim().slice(0, 300);
  if (!q) return { ok: false, status: 400, error: '问题不能为空' };

  const started = Date.now();
  try {
    const res = await fetch(`${baseUrl()}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: modelName(),
        max_tokens: 1024,
        system: '你是一个中立的中文 AI 助手，回答用户问题时直接给出结论与要点，不超过 300 字。',
        messages: [{ role: 'user', content: q }],
        thinking: { type: 'disabled' },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const latencyMs = Date.now() - started;
    const raw = await res.text().catch(() => '');
    if (!res.ok) {
      let msg = raw.slice(0, 200);
      try {
        const j = JSON.parse(raw) as { error?: { message?: string } };
        if (j?.error?.message) msg = j.error.message;
      } catch {
        /* keep raw */
      }
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: 502,
          error: `探测模型密钥无效或已过期（MINIMAX_API_KEY 返回 ${res.status}：${msg}）。请更新密钥后重启服务，或改用「手工录入」。`,
        };
      }
      return { ok: false, status: 502, error: `探测模型返回 ${res.status}：${msg}` };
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
      return { ok: false, status: 502, error: '探测模型返回无法解析' };
    }
    if (!answer) return { ok: false, status: 502, error: '探测模型返回空回答' };
    return { ok: true, answer: answer.slice(0, 4000), latencyMs, model: modelName() };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 504, error: `探测模型请求失败：${message.slice(0, 160)}` };
  }
}
