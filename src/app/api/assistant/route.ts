import { NextRequest } from 'next/server';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { readFile, stat } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 兜底加载 .env.production —— Next.js 生产模式会自动加载，
 * 但若 pm2 启动时 NODE_ENV 不是 production（例如手工 pm2 start npm），
 * 就不会加载。这里显式补一次，保证 MINIMAX_API_KEY 一定读得到。
 */
function ensureEnvLoaded() {
  if (process.env.MINIMAX_API_KEY) return;
  try {
    const dotenv = require('dotenv');
    for (const f of ['.env.production', '.env.local']) {
      const p = path.join(process.cwd(), f);
      if (existsSync(p)) dotenv.config({ path: p });
    }
  } catch {
    /* dotenv 不可用时忽略，走进程环境变量 */
  }
}

/**
 * 官网 AI 助手（招商加盟 + 操作手册问答）
 *
 * 模型：MiniMax M3（Anthropic 兼容协议）
 *   base_url : https://api.minimax.cn/anthropic   （国内）
 *              https://api.minimax.io/anthropic   （国际）
 *   model    : MiniMax-M3（1M 上下文）
 *
 * 知识库：整份《新零售V3操作手册》正文（约 9.5 万字）+ 招商加盟口径，
 *         一次性注入 system prompt。手册体量远小于 M3 的上下文窗口，
 *         因此不做 RAG 检索 —— 检索会漏召回，全量注入答案更准。
 */

type Message = { role: 'user' | 'assistant'; content: string };

/**
 * 知识库文件位置。
 *
 * ⚠️ 刻意不放 public/ —— public 会被 nginx 直出，任何人可直接下载整份手册全文。
 *    改为随 next 包打进项目根的 kb/，仅服务端 API 可读。
 */
const KB_CANDIDATES = [
  path.join(process.cwd(), 'kb', 'knowledge.json'),
  path.join(process.cwd(), 'public', 'kb', 'knowledge.json'),
];

type KBContent = { franchise: string; manual: string };

/**
 * 知识库缓存：按文件 mtime 失效（此前只缓存不失效，重建 kb 后要重启进程才生效）。
 */
let kbCache: { mtimeMs: number; content: KBContent } | null = null;

async function loadKB(): Promise<{ mtimeMs: number; content: KBContent }> {
  let lastErr: unknown = null;
  for (const p of KB_CANDIDATES) {
    try {
      const st = await stat(p);
      if (kbCache && kbCache.mtimeMs === st.mtimeMs) return kbCache;
      const raw = await readFile(p, 'utf-8');
      const content = JSON.parse(raw) as KBContent;
      kbCache = { mtimeMs: st.mtimeMs, content };
      return kbCache;
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`知识库加载失败: ${String(lastErr)}`);
}

/**
 * 手册章节切分结果（模块级缓存，随知识库 mtime 失效）：
 * 110 章全文切分 + 全量目录骨架只做一次，后续请求只做打分与预算截取。
 */
interface ManualIndex {
  raw: string;
  chapters: string[];
  /** 每章标题行（"# …"），用于目录骨架与标题命中加权 */
  heads: string[];
  outline: string;
}

let manualIndexCache: { mtimeMs: number; index: ManualIndex } | null = null;

function getManualIndex(manual: string, mtimeMs: number): ManualIndex {
  if (manualIndexCache && manualIndexCache.mtimeMs === mtimeMs) return manualIndexCache.index;
  const chapters = manual.split(/\n(?=# )/);
  const heads = chapters.map((c) => {
    const nl = c.indexOf('\n');
    return nl > 0 ? c.slice(0, nl) : c.slice(0, 30);
  });
  const index: ManualIndex = { raw: manual, chapters, heads, outline: heads.join(' | ') };
  manualIndexCache = { mtimeMs, index };
  return index;
}

/**
 * 系统提示分两块：
 *   block 1（静态）：角色 + 招商口径 + 回答规则 —— 每次请求完全相同，
 *                    标 cache_control 走 provider 的 prompt cache（Anthropic 兼容）。
 *   block 2（动态）：本次检索出的手册章节 —— 随问题变化，不缓存。
 */
const SYSTEM_STATIC = `你是「路耐 LUNAI」官网的 AI 助手，服务于两类访客：想加盟的合作方，以及已购买系统的客户。

## 你的知识来源
<franchise_knowledge>
{{FRANCHISE}}
</franchise_knowledge>

下面的第二条系统消息是 <manual_knowledge>（《新零售V3操作手册》相关章节 + 全量目录骨架）。

## 回答规则
1. 只依据上述知识库回答。手册里写了什么就说什么，招商口径以 franchise 部分为准。
2. 手册章节标题即锚点。回答操作类问题时，先说清楚在哪个菜单路径下操作，再给步骤。
   引用操作路径时，用【模块】→【功能】的方括号格式，例如：【营销】→【优惠券管理】。
   同一功能在手册里可能有多个入口（如分账设置在【门店】下、分账中台在【财务】下），
   若上下文里存在多条路径，请全部列出并说明各自适用场景，不要只给一条。
3. 涉及具体金额、比例、周期（加盟费、抽佣点位、回本月份、店铺面积、编制人数）时，
   必须原样引用知识库中的数字，不得自行推算或取整。
4. 知识库里没有的内容，直接说明"手册中暂未收录"，然后给出建议的下一步
   （例如提示对方查看手册对应章节，或留下联系方式转人工）。不要编造。
5. 回答用简体中文，简洁直接。操作类问题给出可执行的步骤；招商类问题先讲清模式与成本结构，再讲流程。
6. 涉及招商意向、报价、合同、到店洽谈等需要人工介入的话题，回答末尾主动附上：
   加盟热线 400-0678-558，工作时间周一至周五 9:00-18:00。
7. 不要输出 Markdown 表格以外的复杂排版（可使用简单列表），也不要在开头写"根据知识库"这类元话术。

现在开始回答访客的问题。`;

function buildStaticSystem(franchise: string) {
  return SYSTEM_STATIC.replace('{{FRANCHISE}}', franchise);
}

function buildManualBlock(manual: string) {
  return `<manual_knowledge>
${manual}
</manual_knowledge>

以上 <manual_knowledge> 是本次问题相关的操作手册内容（含全量目录骨架），回答依据以此为准。`;
}

/**
 * 按问题检索相关章节，减少无关上下文（降延迟 + 降 token）。
 *
 * 手册以 "# 章节名" 分节。中文不做整词匹配 —— 用户问「怎么设置门店分账」，
 * 手册里写的是「总部给门店分账配置」，整词匹配必然落空。
 * 改用「中文 bigram + 完整长词 + 英文词」组合，命中标题权重更高。
 */
function tokenize(q: string): string[] {
  const cleaned = q.replace(/[？?。！!，,、；;：:\s]+/g, '');
  const tokens = new Set<string>();
  for (const seg of cleaned.match(/[\u4e00-\u9fa5]+|[a-zA-Z0-9]+/g) || []) {
    if (seg.length >= 3) {
      tokens.add(seg);
      for (let i = 0; i < seg.length - 1; i++) tokens.add(seg.slice(i, i + 2));
    } else if (seg.length === 2) {
      tokens.add(seg);
    }
  }
  return [...tokens];
}

/**
 * 注入手册的字符预算（≈ 8–12k tokens）。
 * 之前固定取 20 章 + 全量目录，实测单次 prompt 约 2 万字；
 * 改为按预算顺序装入：高分章节优先，装不下就停（至少装 1 章）。
 * 同一功能的多个入口章节通常在打分上都靠前，预算内基本都能保留。
 */
const MANUAL_CHAR_BUDGET = 12000;

function sliceManual(index: ManualIndex, question: string): string {
  const { chapters, heads, outline, raw } = index;
  if (chapters.length < 2) return raw;

  const tokens = tokenize(question);
  if (!tokens.length) return raw;

  const scored = chapters
    .map((c, i) => {
      const head = heads[i];
      let s = 0;
      for (const t of tokens) {
        if (head.includes(t)) s += 8;       // 命中章节标题
        else if (c.includes(t)) s += 1;    // 命中正文
      }
      return { c, s };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);

  if (!scored.length) return raw;

  // 相关章节正文（按字符预算截断）+ 全量目录骨架（保证模型仍知道整体结构）
  const picked: string[] = [];
  let used = outline.length + 64;
  for (const x of scored) {
    if (picked.length > 0 && used + x.c.length > MANUAL_CHAR_BUDGET) break;
    picked.push(x.c);
    used += x.c.length;
  }

  return `# 手册目录\n${outline}\n\n# 相关章节内容\n${picked.join('\n\n')}`;
}

// 输入上限（2026-12-28 安全整改）：防止超长提示词 / 海量历史撑爆上下文与成本
const MAX_MESSAGE_LENGTH = 500;
const MAX_HISTORY_ITEMS = 20;
const MAX_HISTORY_TOTAL_LENGTH = 8000;
// 每 IP 5 分钟最多 20 次对话请求
const ASSISTANT_IP_LIMIT = 20;
const ASSISTANT_IP_WINDOW_MS = 5 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    // 2026-12-28 安全整改：按 IP 限流（公开助手接口，暂不强制登录）
    const ip = getClientIp(request);
    const limitResult = rateLimit(`assistant:${ip}`, ASSISTANT_IP_LIMIT, ASSISTANT_IP_WINDOW_MS);
    if (!limitResult.allowed) {
      return new Response(JSON.stringify({ error: '请求过于频繁，请稍后再试' }), {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(limitResult.retryAfterSeconds),
        },
      });
    }

    const body = await request.json();
    const { message, conversationHistory = [] } = body || {};

    if (!message || typeof message !== 'string' || !message.trim()) {
      return new Response(JSON.stringify({ error: '消息不能为空' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      return new Response(JSON.stringify({ error: `消息过长，请控制在 ${MAX_MESSAGE_LENGTH} 字以内` }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!Array.isArray(conversationHistory) || conversationHistory.length > MAX_HISTORY_ITEMS) {
      return new Response(JSON.stringify({ error: '会话历史过多，请刷新页面后重试' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const historyTotalLength = conversationHistory.reduce(
      (n: number, m: Message) => n + (typeof m?.content === 'string' ? m.content.length : 0),
      0
    );
    if (historyTotalLength > MAX_HISTORY_TOTAL_LENGTH) {
      return new Response(JSON.stringify({ error: '会话历史过长，请刷新页面后重试' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    ensureEnvLoaded();

    const apiKey = process.env.MINIMAX_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'AI 助手未配置' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const baseUrl = (
      process.env.MINIMAX_BASE_URL || 'https://api.minimax.cn/anthropic'
    ).replace(/\/$/, '');
    const model = process.env.MINIMAX_MODEL || 'MiniMax-M3';

    const { mtimeMs, content: kb } = await loadKB();
    const manualIndex = getManualIndex(kb.manual, mtimeMs);
    const staticSystem = buildStaticSystem(kb.franchise);
    const manualBlock = buildManualBlock(sliceManual(manualIndex, message));

    // 只保留最近若干轮，避免上下文无限增长
    const history: Message[] = conversationHistory
      .filter((m: Message) => m && (m.role === 'user' || m.role === 'assistant') && m.content)
      .slice(-8);

    const messages = [
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: message.trim() },
    ];

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const callMessages = (useCacheControl: boolean) =>
            fetch(`${baseUrl}/v1/messages`, {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
              },
              body: JSON.stringify({
                model,
                max_tokens: 2048,
                // Anthropic 兼容 prompt cache：静态块（角色 + 招商口径 + 规则）标 cache_control，
                // 动态的手册章节块不缓存
                system: useCacheControl
                  ? [
                      { type: 'text', text: staticSystem, cache_control: { type: 'ephemeral' } },
                      { type: 'text', text: manualBlock },
                    ]
                  : `${staticSystem}\n\n${manualBlock}`,
                messages,
                stream: true,
                thinking: { type: 'disabled' },
              }),
            });

          let res = await callMessages(true);
          // provider 不认 system 数组 / cache_control 时（400/422）退回纯字符串重试一次
          if (res.status === 400 || res.status === 422) {
            const errText = await res.text().catch(() => '');
            console.warn('[assistant] prompt cache 形式被拒绝，退回纯字符串 system:', res.status, errText.slice(0, 200));
            res = await callMessages(false);
          }

          if (!res.ok || !res.body) {
            const err = await res.text().catch(() => '');
            console.error('MiniMax error:', res.status, err.slice(0, 500));
            controller.enqueue(
              encoder.encode('\n\n抱歉，AI 助手暂时无法响应，请稍后再试，或拨打加盟热线 400-0678-558。')
            );
            controller.close();
            return;
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let sawText = false;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            // SSE: 逐行解析 data: {...}
            let idx: number;
            while ((idx = buffer.indexOf('\n')) >= 0) {
              const line = buffer.slice(0, idx).trim();
              buffer = buffer.slice(idx + 1);
              if (!line.startsWith('data:')) continue;
              const payload = line.slice(5).trim();
              if (!payload || payload === '[DONE]') continue;
              try {
                const evt = JSON.parse(payload);
                const delta = evt.delta?.text ?? evt.content_block?.text ?? '';
                if (delta) {
                  sawText = true;
                  controller.enqueue(encoder.encode(delta));
                }
              } catch {
                /* 忽略非 JSON 心跳行 */
              }
            }
          }

          if (!sawText) {
            controller.enqueue(
              encoder.encode('抱歉，我暂时没能理解这个问题。你可以在左侧目录查阅《操作手册》，或拨打加盟热线 400-0678-558。')
            );
          }
          controller.close();
        } catch (error: unknown) {
          console.error('Assistant stream error:', error);
          controller.enqueue(
            encoder.encode('\n\n抱歉，服务暂时不可用，请稍后再试。')
          );
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error: unknown) {
    console.error('Assistant API error:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : '服务异常' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
