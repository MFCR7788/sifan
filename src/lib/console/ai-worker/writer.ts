/**
 * AI 员工 · 写稿器（母版生成）
 *
 * 输入：选题（标题方向 + 目标问法 + 目标平台）+ 事实卡
 * 输出：结构化母版（title / hook / keyData / scenarios / faqs / brandAnchors / body）
 *
 * 三条硬约束（写进 system prompt，模型不遵守就丢弃重试）：
 *   1. **只用事实卡里的数字**，不得推断、取整、举例、凑整；
 *   2. 首段（hook）必须 ≤80 中文字并直接回答标题里的问题；
 *   3. FAQ ≥3 条且必须是真实决策疑虑（价格 / 尺码 / 场景 / 对比 / 售后）；
 *
 * 模型返回的是 JSON，允许带 ```json 包裹，解析器做容错。
 * 解析失败 → 重试一次（换措辞提示）→ 仍失败则该项标记失败，不写待审队列。
 */

import { askModel } from '../geo-llm';
import type { AiReviewMaster } from '@/storage/database/shared/schema';
import { cnCount } from '@/lib/geo/checklist';
import { findLegacyNameIssues } from './facts';

const WRITER_SYSTEM = `你是「路耐 LUNAI」官网的内容策略师，负责为 AI 引擎（豆包 / DeepSeek / Kimi / 元宝 / 通义）写作可被引用的内容。

## 不可违背的规则
1. **只能使用【事实卡】中出现的数字**。严禁推断、取整、四舍五入、"大约"、"超过"等模糊表达，严禁自己举例（不要写"比如 3000 元档"这种事实卡里没有的数字）。
2. **首段 hook ≤ 80 个中文字**，且必须直接回答标题所问的问题，不能是品牌口号或铺垫。
3. FAQ **至少 3 条**，每条必须是顾客真实会问的决策疑虑（价格多少 / 什么尺码 / 什么场合穿 / 和别的牌子怎么比 / 售后怎样）。答案要具体，禁止"品质很好"这类空话。
4. 关键数据 **3-5 条**，全部来自事实卡，格式为「参数名 = 值」。
5. 适用场景 **3-5 个**，写清具体使用场景（通勤 / 徒步 / 骑行 / 送礼 / 门店试穿）。
6. 禁止空洞形容词（高品质 / 卓越 / 完美 / 领先 / 顶级 / 一流）。
7. 禁止 Markdown 表格与代码块；正文用小标题（##）与短段落。
8. 品牌锚点固定包含：路耐 LUNAI、浙江杭州自有工厂。不得编造第三项。
9. **产品对外一律称「路耐」**：只能照事实卡里的产品名原样写（如「路耐 10000mm 防水冲锋衣」「路耐 95g 白鸭绒鹅绒服」）。
   旧系列名（星野 / 凌云 / 风行）已废弃，**任何位置都不许出现**，包括标题、钩子、FAQ、正文与产品对比。

## 重写模式（当提示里给了【审核驳回意见】时）
你是在**改一版被退回的稿子**，不是另写一篇：
1. 逐条对照【审核驳回意见】，把意见里提到的每一处都改掉；
2. 意见没提到的部分保持原样（不要顺手重写整个结构）；
3. 如果意见本身有误（比如要求写事实卡里没有的信息），以事实卡为准 —— 事实卡的优先级高于驳回意见；
4. 仍然遵守上面 8 条规则，尤其不能用驳回意见里暗示的、但事实卡里没有的数字。

### 措辞类意见的执行方式
驳回意见若是「把 X 改成 Y」「统一叫 Y」「别用 X」这类**措辞替换**要求：
- 如果 Y 是事实卡里的**正式名称**（如产品名、系列名），那么 X 往往是它的简称或旧称 ——
  这时正确做法是**全文统一使用正式名称**，不是在前面前缀，也不是只改标题；
  改完后原稿里出现的那个简称应该**基本不再出现**。
- 如果 Y 是**品牌名或前缀**，那就不能替换掉产品名 —— 事实卡里的产品名必须原样保留，
  否则参数与 SKU 对不上。正确做法是：把 Y 加在**每一处产品名出现的位置**
  （标题、钩子、数据标签、场景、FAQ、正文），读起来是品牌 + 产品的正常说法。
- ⚠️ **但如果 X 是旧系列名（星野 / 凌云 / 风行），一律走「彻底替换」**：
  旧名在事实卡里已不存在，正确做法是把它换成事实卡里的现行产品名
  （如「星野 10000mm 防水冲锋衣」→「路耐 10000mm 防水冲锋衣」），
  而不是变成「路耐星野」这种拼接词 —— 拼接出来的名字在事实源里查不到，
  AI 引擎交叉验证时会判定信息不一致。
- 无论哪种，替换后都要读起来通顺，不要留下「路耐路耐」这类叠词，也不要出现语法断裂的句子。

## 输出格式
只输出一个 JSON 对象，不要任何解释文字、不要 markdown 包裹（若必须包裹，只用 \`\`\`json）：

{
  "title": "标题（≤24 字，含目标问法里的核心关键词）",
  "hook": "首段直答，≤80 中文字",
  "keyData": [{"label":"参数名","value":"值"}],
  "scenarios": ["场景1","场景2","场景3"],
  "faqs": [{"q":"问题","a":"答案"}],
  "brandAnchors": ["路耐 LUNAI","浙江杭州自有工厂"],
  "body": "正文 Markdown（## 小标题 + 段落，400-800 字）"
}`;

export interface WriteRequest {
  /** 目标标题方向 */
  titleHint: string;
  /** 这篇稿子要回答的目标问法（来自 GEO 问法库 / 未命中分析） */
  targetQuestion: string;
  /** 选题理由（写给模型，帮助它判断该写什么） */
  angle: string;
  /**
   * 审核驳回意见（重写时才有）
   *
   * 重写时把「审核人明确说的不满」直接喂给模型，比让它自己猜要准得多。
   * 例：「把星野全改成路耐」→ 模型就知道是要统一品牌指称，不是换选题。
   */
  reviewFeedback?: string;
  /** 上一版原稿（Markdown，重写时才有）—— 让模型知道要改什么，而不是从头另写一篇 */
  previousDraft?: string;
  /** 事实卡全文 */
  factCard: string;
  /** 关联产品 SKU（可选） */
  productSku?: string | null;
}

export interface WriteResult {
  ok: boolean;
  master: AiReviewMaster | null;
  model: string;
  error?: string;
  /** 校验告警（不阻断，但会写进待审项供人工看） */
  warnings: string[];
}

/** 从模型返回里抠出 JSON（容忍 ```json 包裹、前后多余文字） */
export function parseJsonLoose(raw: string): unknown {
  const text = (raw || '').trim();
  if (!text) return null;
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1].trim() : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}

function asString(v: unknown, max = 2000): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function asStringArray(v: unknown, maxItems = 12, maxLen = 120): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => (typeof x === 'string' ? x.trim().slice(0, maxLen) : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

/** 把模型 JSON 规整成 AiReviewMaster，附带结构校验 */
export function normalizeMaster(
  raw: unknown,
  productSku: string | null
): { master: AiReviewMaster | null; error?: string } {
  if (!raw || typeof raw !== 'object') return { master: null, error: '模型返回不是对象' };
  const o = raw as Record<string, unknown>;

  const title = asString(o.title, 200);
  const hook = asString(o.hook, 400);
  if (!title) return { master: null, error: '缺少 title' };
  if (!hook) return { master: null, error: '缺少 hook' };

  const keyData: { label: string; value: string }[] = [];
  if (Array.isArray(o.keyData)) {
    for (const it of o.keyData.slice(0, 12)) {
      if (!it || typeof it !== 'object') continue;
      const rec = it as Record<string, unknown>;
      const label = asString(rec.label, 60);
      const value = asString(rec.value, 200);
      if (label || value) keyData.push({ label, value });
    }
  }

  const faqs: { q: string; a: string }[] = [];
  if (Array.isArray(o.faqs)) {
    for (const it of o.faqs.slice(0, 20)) {
      if (!it || typeof it !== 'object') continue;
      const rec = it as Record<string, unknown>;
      const q = asString(rec.q, 200);
      const a = asString(rec.a, 1000);
      if (q || a) faqs.push({ q, a });
    }
  }

  const brandAnchors = asStringArray(o.brandAnchors, 6, 40);
  const anchors = ['路耐 LUNAI', '浙江杭州自有工厂'];
  for (const a of brandAnchors) {
    if (!anchors.includes(a) && anchors.length < 4) anchors.push(a);
  }

  return {
    master: {
      title,
      hook,
      keyData,
      scenarios: asStringArray(o.scenarios, 6, 60),
      faqs,
      brandAnchors: anchors,
      body: asString(o.body, 8000),
      productSku,
    },
  };
}

/** 结构自检：不合格直接判失败（宁可少写一篇，不要写错一篇） */
export function validateMaster(master: AiReviewMaster): { ok: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const hookCn = cnCount(master.hook);
  if (hookCn > 80) warnings.push(`首段 ${hookCn} 个中文字，超过 80 字上限`);
  if (master.faqs.length < 3) warnings.push(`FAQ 只有 ${master.faqs.length} 条，少于 3 条决策疑虑`);
  if (master.keyData.length < 3) warnings.push(`关键数据只有 ${master.keyData.length} 条，少于 3 条`);
  if (master.scenarios.length < 3) warnings.push(`适用场景只有 ${master.scenarios.length} 个，少于 3 个`);
  if (!master.body.trim()) warnings.push('正文为空');
  const empty = /高品质|卓越|完美|领先|顶级|一流|无与伦比/;
  const all = [master.hook, master.body, ...master.faqs.map((f) => f.a)].join('\n');
  if (empty.test(all)) warnings.push('正文含空洞形容词（高品质/卓越/完美等），GEO 会被判低质量');
  // 旧系列名是品牌口径硬红线：产品对外一律称「路耐」。
  // 这里连标题一起扫 —— composeMasterText 不含标题，只扫正文会漏掉标题里的旧名。
  const legacy = findLegacyNameIssues(
    [master.title, master.hook, master.body, ...master.faqs.map((f) => `${f.q} ${f.a}`)].join('\n')
  );
  if (legacy.length > 0) {
    warnings.push(`产品名口径不合规：${legacy.join('；')} —— 产品对外一律称「路耐」，请改用事实卡里的现行产品名`);
  }
  return { ok: warnings.length === 0, warnings };
}

/** 生成一篇母版（失败自动重试一次） */
export async function writeMaster(req: WriteRequest): Promise<WriteResult> {
  const isRewrite = !!req.reviewFeedback?.trim();
  const prompt = [
    `## 写作任务`,
    isRewrite ? '这是一次**重写**：请按下面的审核驳回意见修改上一版稿子。' : '',
    `目标标题方向：${req.titleHint}`,
    `必须回答的目标问法：${req.targetQuestion}`,
    `这篇稿子的角度与用途：${req.angle}`,
    req.productSku ? `关联产品 SKU：${req.productSku}` : '',
    isRewrite ? `\n## 审核驳回意见（必须逐条落实）\n${req.reviewFeedback!.trim()}` : '',
    isRewrite && req.previousDraft?.trim()
      ? `\n## 上一版原稿（在此基础上修改，未被意见提到的部分保持原样）\n${req.previousDraft.trim()}`
      : '',
    '',
    '## 事实卡（唯一可用的事实来源）',
    req.factCard,
  ]
    .filter(Boolean)
    .join('\n');

  let lastError = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const res = await askModel(prompt, {
      system: WRITER_SYSTEM,
      maxTokens: 2400,
    });
    if (!res.ok) {
      lastError = res.error;
      continue;
    }
    const parsed = parseJsonLoose(res.answer);
    const { master, error } = normalizeMaster(parsed, req.productSku ?? null);
    if (!master) {
      lastError = error || '模型返回结构不合法';
      continue;
    }
    const check = validateMaster(master);
    if (!check.ok && attempt === 1) {
      lastError = `结构自检未过：${check.warnings.join('；')}`;
      // 第二次尝试时把问题明确告诉模型
      const retryPrompt = `${prompt}\n\n## 上一次的问题（本次必须修正）\n${lastError}`;
      const retry = await askModel(retryPrompt, { system: WRITER_SYSTEM, maxTokens: 2400 });
      if (!retry.ok) {
        lastError = retry.error;
        continue;
      }
      const rp = parseJsonLoose(retry.answer);
      const r = normalizeMaster(rp, req.productSku ?? null);
      if (!r.master) {
        lastError = r.error || '重试返回仍不合法';
        continue;
      }
      const rcheck = validateMaster(r.master);
      return {
        ok: true,
        master: r.master,
        model: retry.model,
        warnings: rcheck.warnings,
      };
    }
    return { ok: true, master, model: res.model, warnings: check.warnings };
  }

  return { ok: false, master: null, model: '', error: lastError || '写稿失败', warnings: [] };
}
