/**
 * AI 员工 · 事实卡与数字白名单
 *
 * 为什么需要这个文件：
 *   AI 写文案最容易出的错是**编数字** —— 「充绒量 120g」「静水压 20000mm」「年销 10 万件」
 *   这类数字在事实源里根本不存在，但读起来非常像真的。一旦写进对外内容，
 *   AI 引擎交叉验证时会判定信息不一致 → 直接不引用我们，整篇内容的 GEO 价值归零。
 *
 * 做法（两道）：
 *   1) **喂给模型前**：把事实源（products.ts + facts.ts + 品牌变量）压成一张「事实卡」，
 *      并在 system prompt 里明令「只能使用事实卡中的数字，不得推断、不得取整、不得举例」。
 *   2) **模型返回后**：把生成文本里的所有量纲数字（mm / g / ℃ / 元 / % / 年 / m² …）
 *      抽出来，与事实卡白名单比对。**白名单外的数字 = 事实越界**，
 *      记进 ai_review_items.factIssues，审核页会标红提醒 BOSS。
 *
 * 白名单的构造：遍历 products.ts 的每个产品（价格 + 每条 spec 的 value）、
 * facts.ts 的 productFacts / storeFacts / foundingDate、以及品牌变量值，
 * 把其中出现的所有数字（含小数、负号、千分位写法）收进集合。
 */

import { PRODUCTS } from '@/lib/products';
import { productFacts, storeFacts, foundingDate, address } from '@/lib/facts';

/**
 * 量纲数字的识别：带单位或百分号才算「需要核对的事实数字」。
 *
 * ⚠️ 单位后必须跟词边界，否则会把正常词组误判：
 *   「999 家庭年卡」里的「家」不是单位、「4 个场景」里的「个」后面跟「场景」、
 *   「万元」不是「万」单位 —— 因此对易混单位加负向前瞻。
 */
const QUANTITY_RE =
  /(-?\d[\d,，]*(?:\.\d+)?)\s*(mm|cm|m²|㎡|g\/m²|g|kg|℃|°C|元|块|%|％|年|个月|天|小时|款|档|层|人|家(?!庭|属|长|常|乡|电)|个(?!体|人|数|性|股|国)|条(?!件|目)|万(?!元)|件|次|倍)/g;

/** 数字归一：去千分位逗号、去尾部 .0 */
function normalizeNumber(raw: string): string {
  let n = raw.replace(/[,，]/g, '');
  if (n.endsWith('.0')) n = n.slice(0, -2);
  return n;
}

/** 从一段文本里抽出所有量纲数字（去重） */
export function extractQuantities(text: string): string[] {
  const out = new Set<string>();
  const src = text || '';
  let m: RegExpExecArray | null;
  QUANTITY_RE.lastIndex = 0;
  while ((m = QUANTITY_RE.exec(src)) !== null) {
    // 全角逗号是句子分隔符，不是千分位 —— 见 findFactIssues 里的同款说明
    const segs = m[1].includes('，')
      ? m[1].split('，').filter((s) => s.trim().length > 0)
      : [m[1]];
    const unit = m[2];
    for (let i = 0; i < segs.length; i += 1) {
      const num = normalizeNumber(segs[i]);
      const segUnit = i === segs.length - 1 ? unit : '';
      if (!num || num === '-') continue;
      out.add(`${num}${segUnit}`);
    }
  }
  return [...out];
}

/**
 * 事实源里出现的全部合法数字（含纯数字形式，用于匹配「10000mm」里的 10000）
 *
 * @param vars 品牌变量（库里的 brand_variables）—— 优惠券档位、颜色数等也是事实
 */
function buildNumberSet(vars: Record<string, string> = {}): Set<string> {
  const set = new Set<string>();
  const add = (v: unknown) => {
    if (v === null || v === undefined) return;
    if (typeof v === 'number') {
      set.add(String(v));
      if (Number.isInteger(v)) set.add(String(v));
      return;
    }
    if (typeof v !== 'string') return;
    // 从字符串里抓所有数字（含负号、小数）
    const re = /-?\d+(?:\.\d+)?/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(v)) !== null) {
      const n = normalizeNumber(m[0]);
      set.add(n);
      // 温度区间「-5 ~ 15」这类：15℃ 也是合法
      set.add(n.replace(/^-/, ''));
    }
  };

  for (const p of PRODUCTS) {
    add(p.price);
    add(p.sku);
    for (const s of p.specs) add(s.value);
    add(p.summary);
    add(p.description);
    for (const s of p.scenarios) add(s);
    for (const f of p.faq) {
      add(f.question);
      add(f.answer);
    }
  }

  for (const [k, v] of Object.entries(productFacts)) add(v);
  for (const [k, v] of Object.entries(storeFacts)) {
    if (typeof v === 'string' || typeof v === 'number') add(v);
    if (Array.isArray(v)) for (const it of v) add(it);
  }
  add(foundingDate.parentCompany);
  add(foundingDate.factoryYear);
  add(foundingDate.timeline); // 沿革里的 2018 / 2020 / 2024 / 2026
  add(address.postalCode);

  // 品牌变量：优惠券档位（9.9 / 39 / 199 / 999）、颜色数、防水指标等同样是事实
  for (const v of Object.values(vars)) add(v);

  return set;
}

let numberSetCache: { key: string; set: Set<string> } | null = null;
function legalNumbers(vars: Record<string, string> = {}): Set<string> {
  const key = JSON.stringify(vars);
  if (!numberSetCache || numberSetCache.key !== key) {
    numberSetCache = { key, set: buildNumberSet(vars) };
  }
  return numberSetCache.set;
}

/**
 * 事实越界检查：返回生成文本中「不在事实源白名单」的量纲数字清单。
 *
 * 判定规则：
 *   - 取数字部分（不含单位）比对白名单；
 *   - 「年/个月/天/小时/次/倍/家/个/条」这类泛用计数词若数字是 1-12 视作正常表述
 *     （如「3 个场景」「2 种颜色」），不报；
 *   - 其余（如 mm / g / ℃ / 元 / %）一律要求命中白名单。
 */
export function findFactIssues(
  text: string,
  vars: Record<string, string> = {},
  extraAllowed: string[] = []
): string[] {
  const allowed = legalNumbers(vars);
  for (const e of extraAllowed) {
    const re = /-?\d+(?:\.\d+)?/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(e)) !== null) allowed.add(normalizeNumber(m[0]));
  }

  const issues: string[] = [];
  const src = text || '';
  // ⚠️ 必须复用 QUANTITY_RE，不能另写一份：
  //   之前这里曾用一份「简化版」正则，丢了负向前瞻（家(?!庭|属|长|常|乡|电) 等），
  //   于是「999 家庭年卡」被判成「999家」→ 误报。两份正则各自演化必然出这种错。
  const re = new RegExp(QUANTITY_RE.source, 'g');
  let m: RegExpExecArray | null;
  const generic = new Set(['个月', '天', '小时', '次', '倍', '家', '个', '条', '块', '款', '层', '人', '件']);
  while ((m = re.exec(src)) !== null) {
    // ⚠️ 全角逗号「，」是句子分隔符，不是千分位：
    //   「创立于 2018，2026 年完成品牌升级」里 2018 与 2026 是两个独立数字，
    //   若当成千分位拼成「20182026」再比白名单 → 必然误报（2026 本身是合法事实）。
    //   半角逗号「,」才是千分位（1,000），保持原有的整体处理。
    const segs = m[1].includes('，')
      ? m[1].split('，').filter((s) => s.trim().length > 0)
      : [m[1]];
    const unit = m[2];
    for (let i = 0; i < segs.length; i += 1) {
      const num = normalizeNumber(segs[i]);
      // 只有最后一段带单位（「2026年」）；前面的段（「2018」）是裸数字，不构成量纲声明
      const segUnit = i === segs.length - 1 ? unit : '';
      if (!num || num === '-') continue;
      const bare = num.replace(/^-/, '');
      if (allowed.has(num) || allowed.has(bare)) continue;
      // 泛用计数词 + 小数字 → 视为正常表述
      if (generic.has(segUnit)) {
        const n = Number(bare);
        if (Number.isFinite(n) && n >= 1 && n <= 12) continue;
      }
      issues.push(`${num}${segUnit}`);
    }
  }
  return [...new Set(issues)];
}

/** 事实源里的正式产品名（用于校验「替换型 vs 前缀型」驳回意见） */
export function productNameList(): string {
  return PRODUCTS.map((p) => p.name).join('、');
}

/**
 * 已废弃的产品系列名（2026-12-30 BOSS 定：产品品牌名一律用「路耐」）
 *
 * 星野 / 凌云 / 风行 曾经是官网在售系列的对外名称，2026-12-30 起统一改为
 * 「路耐 + 参数/品类」（路耐 10000mm 防水冲锋衣、路耐 95g 白鸭绒鹅绒服、
 * 路耐软壳外套）。旧名只保留作历史别名与 URL 兼容，不再对外使用。
 *
 * 为什么要有这层机械检查：光在 system prompt 里写「不要用旧名」不够 ——
 * 模型仍可能因为训练语料里的产品名、或因为驳回意见里引用了旧名而写出来。
 * 所以生成后再扫一遍，命中就拦下来标红，和事实越界检查一个层级。
 */
export const LEGACY_SERIES_NAMES = ['星野', '凌云', '风行'] as const;

/**
 * 扫出生成文本里残留的旧系列名。
 *
 * 返回的是「在什么位置出现了几次」，便于审核人一眼看出严重程度。
 */
export function findLegacyNameIssues(text: string): string[] {
  const src = text || '';
  if (!src) return [];
  const issues: string[] = [];
  for (const name of LEGACY_SERIES_NAMES) {
    const count = src.split(name).length - 1;
    if (count > 0) issues.push(`「${name}」出现 ${count} 次（产品名应统一用「路耐」）`);
  }
  return issues;
}

/**
 * 事实卡：喂给模型的「唯一可用事实」文本。
 *
 * 结构刻意做成「键：值」的紧凑清单 —— 模型对清单式输入的抽取准确率显著高于散文，
 * 且每个数字都能追溯到来源行，便于生成后逐条核对。
 */
export function buildFactCard(vars: Record<string, string> = {}): string {
  const lines: string[] = [];

  lines.push('【公司与品牌事实】');
  lines.push(`品牌名：${vars.brand || '路耐 LUNAI'}`);
  lines.push(`品牌描述：${vars.brand_desc || '路耐户外 · 轻量山系冲锋衣，通勤与山野同一件'}`);
  lines.push(`创立年：${foundingDate.parentCompany}（品牌主体成立）`);
  lines.push(`沿革：${foundingDate.timeline}`);
  lines.push(`总部地址：${address.full}`);
  lines.push(`加盟热线：${vars.hotline || '400-0678-558'}`);
  if (vars.waterproof) lines.push(`防水指标：${vars.waterproof}`);
  if (vars.sku_prefix) lines.push(`SKU 前缀：${vars.sku_prefix}`);

  lines.push('');
  lines.push('【产品事实】（只能使用下列参数与价格，不得推断或取整）');
  lines.push('  命名口径：产品对外一律称「路耐」，不得出现任何旧系列名（星野 / 凌云 / 风行）。');
  for (const p of PRODUCTS) {
    lines.push(`■ ${p.name}（${p.category}，SKU ${p.sku}，官方指导价 ¥${p.price}）`);
    lines.push(`  一句话：${p.summary}`);
    lines.push(`  描述：${p.description}`);
    for (const s of p.specs) lines.push(`  参数：${s.name} = ${s.value}`);
    lines.push(`  场景：${p.scenarios.join('、')}`);
    for (const f of p.faq) lines.push(`  常见问答：${f.question} ${f.answer}`);
  }

  lines.push('');
  lines.push('【门店与团购档位】');
  lines.push(`门店：${storeFacts.name}，营业时间 ${storeFacts.openingHours}，价格区间 ${storeFacts.priceRange}`);
  lines.push(`团购档位：${storeFacts.tiers.map((t) => `${t.name} ¥${t.price}`).join(' / ')}`);
  if (vars.coupon) lines.push(`优惠券：${vars.coupon}`);
  if (vars.colors) lines.push(`配色：${vars.colors}`);

  return lines.join('\n');
}
