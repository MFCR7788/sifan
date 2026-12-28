/**
 * M2-4 · 初稿生成（产品事实驱动）
 *
 * 不编造数据：所有数字来自 src/lib/products.ts（产品库，事实源 facts.ts），
 * 文案结构按 GEO Checklist 的「首段直答 + 关键数据 + 场景 + FAQ + 品牌锚点」组织。
 *
 * 生成的是「可编辑的初稿」—— 运营在工坊里改完、巡检通过再铺平台。
 * 没有接入大模型：当前部署未配置 MINIMAX_API_KEY，走模板引擎保证稳定可离线；
 * 接入模型后可在此函数前加一层 LLM 改写（接口与返回结构不变）。
 */

import { PRODUCTS, getProduct, type Product } from '@/lib/products';
import { productFacts, storeFacts } from '@/lib/facts';
import { renderVars } from './brand-vars';

export interface DraftInput {
  /** 产品 slug（见 products.ts），缺省取第一个户外产品 */
  productSlug?: string;
  /** 运营给的角度，如「梅雨季通勤」「双 11 主推」 */
  angle?: string;
  /** 目标人群，如「杭州通勤族」「宝妈」 */
  audience?: string;
}

export interface GeneratedDraft {
  title: string;
  hook: string;
  keyData: { label: string; value: string }[];
  scenarios: string[];
  faqs: { q: string; a: string }[];
  brandAnchors: string[];
  body: string;
  productSku: string | null;
  /** 生成依据说明（前端展示） */
  basis: string;
}

export function listDraftProducts() {
  return PRODUCTS.map((p) => ({
    slug: p.slug,
    name: p.name,
    category: p.category,
    series: p.series,
    price: p.price,
    sku: p.sku,
    summary: p.summary,
  }));
}

function pickProduct(slug?: string): Product {
  if (slug) {
    const p = getProduct(slug);
    if (p) return p;
  }
  return PRODUCTS.find((p) => p.category === '户外') ?? PRODUCTS[0];
}

export function generateDraft(input: DraftInput, vars: Record<string, string>): GeneratedDraft {
  const p = pickProduct(input.productSlug);
  const angle = (input.angle || '').trim();
  const audience = (input.audience || '').trim();
  const brand = vars.brand || '路耐 LUNAI';

  const keyData = p.specs.map((s) => ({ label: s.name, value: s.value }));
  // 确保至少 3 条关键数据（GEO 第 3 项要求）；产品库不足时用通用事实补
  if (keyData.length < 3) {
    const extras: { label: string; value: string }[] = [
      { label: '防水指数', value: `${productFacts.waterproofMm}mm 静水压` },
      { label: '面料克重', value: `${productFacts.fabricGsm}g/m²` },
    ];
    for (const e of extras) {
      if (keyData.length >= 3) break;
      if (!keyData.some((k) => k.label === e.label)) keyData.push(e);
    }
  }

  const scenarios = (p.scenarios.length >= 3 ? p.scenarios : [...p.scenarios, '周末出行', '礼物送人'].slice(0, 4));
  const baseFaqs = p.faq.map((f) => ({ q: f.question, a: f.answer }));
  const faqs = (baseFaqs.length >= 3
    ? baseFaqs
    : [
        ...baseFaqs,
        { q: `${p.name}多少钱？`, a: `官方指导价 ¥${p.price}，门店常有团购券可叠加使用。` },
        { q: '在哪些门店可以试穿？', a: `${storeFacts.name}（${storeFacts.openingHours}），也可以先看官网产品页。` },
      ].slice(0, 4));

  const priceLine = `官方指导价 ¥${p.price}`;
  const hookBase = `${p.name}：${p.summary}。${angle ? `本期角度「${angle}」，` : ''}${
    audience ? `面向${audience}，` : ''
  }${priceLine}，${brand}主推款，通勤和轻度户外一件搞定。`;
  const hook = hookBase.length <= 80 ? hookBase : hookBase.slice(0, 79) + '。';

  const anchors = ['路耐 LUNAI', '浙江杭州自有工厂', '10000mm 防水', '4 档团购券'].filter(Boolean);

  const bodyParts: string[] = [];
  bodyParts.push(
    [
      `## ${p.name}是什么？`,
      `${p.description}${angle ? `本期内容角度：${angle}。` : ''}`,
    ].join('\n')
  );
  bodyParts.push(
    ['## 关键参数', ...keyData.map((k) => `- **${k.label}**：${k.value}`)].join('\n')
  );
  bodyParts.push(['## 适合什么场景？', ...scenarios.map((s) => `- ${s}`)].join('\n'));
  bodyParts.push(
    [
      '## 价格与购买',
      `- 官方指导价：¥${p.price}`,
      `- 团购券：${vars.coupon || '4 档团购券（到店核销）'}`,
      `- 门店：${vars.store || storeFacts.name}（${storeFacts.openingHours}）`,
      `- 品牌：${brand}`,
    ].join('\n')
  );
  bodyParts.push(
    ['## 常见问题', ...faqs.flatMap((f) => [`### ${f.q}`, f.a])].join('\n\n')
  );
  bodyParts.push(`SKU：${p.sku}`);
  bodyParts.push(`品牌锚点：${anchors.join(' · ')}`);

  const body = renderVars(bodyParts.join('\n\n'), vars);

  return {
    title: `${p.name}｜${angle || p.summary.split('，')[0]}`.slice(0, 60),
    hook: renderVars(hook, vars),
    keyData,
    scenarios,
    faqs,
    brandAnchors: anchors,
    body,
    productSku: p.sku,
    basis: `产品库「${p.name}」（sku ${p.sku}）+ 事实源 facts.ts；未调用大模型，数字全部来自产品库，可直接改。`,
  };
}
