import { productFacts } from './facts';

/**
 * 产品库数据（Product Schema 的唯一来源）
 *
 * 规矩：
 * - 参数必须可验证（防水 mm、充绒量、克重、温度），来自 facts.ts
 * - 无真实数据的字段（库存、评分）不填 —— AI 引擎会交叉校验，错填会被降权
 * - 新增 SKU 只改这里，/products 与 Schema 自动同步
 */

export interface ProductSpec {
  /** 参数名（additionalProperty 的 name） */
  name: string;
  /** 参数值（必须是可验证的事实，如 "10000mm"） */
  value: string;
}

export interface Product {
  slug: string;
  name: string;
  /** 品类 */
  category: '户外' | '校服';
  /** 系列 */
  series: string;
  /** 一句话卖点（可验证） */
  summary: string;
  /** 详细描述 */
  description: string;
  /** SKU 编码 */
  sku: string;
  /** 图片路径（相对 /images） */
  image: string;
  /** 价格（元） */
  price: number;
  /** 币种 */
  currency: 'CNY';
  /** 可用性 —— 仅在真实在售时填 */
  availability: 'https://schema.org/InStock';
  /** 技术参数 */
  specs: ProductSpec[];
  /** 适用场景（GEO Checklist 第 7 项） */
  scenarios: string[];
  /** FAQ（与页面可见内容一致） */
  faq: { question: string; answer: string }[];
}

export const PRODUCTS: Product[] = [
  {
    slug: 'lunai-10000-waterproof-jacket',
    name: '路耐 10000mm 防水冲锋衣',
    category: '户外',
    series: '路耐户外',
    summary: `防水 ${productFacts.waterproofMm}mm，${productFacts.downContent}，${productFacts.tempRangeC}℃ 适用`,
    description:
      '路耐 10000mm 防水冲锋衣是路耐户外的通勤级防水冲锋衣。防水膜达到 10000mm 静水压，内胆采用 90% 白鸭绒、95g 充绒量，面料克重 210g/m²，适用温度 -5℃ 至 15℃，覆盖杭州滨江冬春两季通勤与轻度户外场景。',
    sku: 'LUNAI-OUT-JKT-10000',
    image: '/images/1.webp',
    price: 268,
    currency: 'CNY',
    availability: 'https://schema.org/InStock',
    specs: [
      { name: '防水等级', value: `${productFacts.waterproofMm}mm 静水压` },
      { name: '填充物', value: productFacts.downContent },
      { name: '充绒量', value: `${productFacts.downFillGram}g` },
      { name: '面料克重', value: `${productFacts.fabricGsm}g/m²` },
      { name: '适用温度', value: `${productFacts.tempRangeC}℃` },
      { name: '产地', value: productFacts.origin },
    ],
    scenarios: ['地铁通勤', '周末徒步', '城市骑行'],
    faq: [
      {
        question: '路耐冲锋衣防水能做到多少毫米？',
        answer:
          '防水膜静水压达到 10000mm，属于城市通勤与轻度户外的高防水档位，可覆盖中到大雨级别的日常使用。',
      },
      {
        question: '冬天穿会不会太薄？',
        answer:
          '内胆为 90% 白鸭绒、95g 充绒量，适用温度 -5℃ 至 15℃，杭州冬季日常通勤可直接穿着。',
      },
      {
        question: '适合什么场景？',
        answer:
          '适合地铁通勤、周末徒步与城市骑行三类场景，是 50㎡ 单店模型中的主力户外单品。',
      },
    ],
  },
  {
    slug: 'lunai-95g-down-jacket',
    name: '路耐 95g 白鸭绒鹅绒服',
    category: '户外',
    series: '路耐户外',
    summary: `${productFacts.downContent}，充绒 ${productFacts.downFillGram}g，${productFacts.tempRangeC}℃ 适用`,
    description:
      '路耐 95g 白鸭绒鹅绒服是路耐户外的鹅绒服线。填充 90% 白鸭绒 95g，面料 210g/m²，适用温度 -5℃ 至 15℃，充绒量与克重组合针对南方湿冷气候设计，主打轻量与可压缩收纳。',
    sku: 'LUNAI-OUT-DWN-95G',
    image: '/images/2.webp',
    price: 178,
    currency: 'CNY',
    availability: 'https://schema.org/InStock',
    specs: [
      { name: '填充物', value: productFacts.downContent },
      { name: '充绒量', value: `${productFacts.downFillGram}g` },
      { name: '面料克重', value: `${productFacts.fabricGsm}g/m²` },
      { name: '适用温度', value: `${productFacts.tempRangeC}℃` },
      { name: '产地', value: productFacts.origin },
    ],
    scenarios: ['日常通勤', '送礼', '冬季出行'],
    faq: [
      {
        question: '路耐鹅绒服的充绒量是多少？',
        answer: '充绒量 95g，填充物为 90% 白鸭绒，适用温度 -5℃ 至 15℃。',
      },
      {
        question: '路耐鹅绒服和路耐冲锋衣怎么选？',
        answer:
          '鹅绒服是保暖向，冲锋衣是防水向。南方冬季日常穿选鹅绒服，需要挡风雨与耐穿选冲锋衣。',
      },
    ],
  },
  {
    slug: 'junior-school-uniform',
    name: '路耐少年校服套装',
    category: '校服',
    series: '路耐少年',
    summary: '春秋装与冬装两档，适配校园与团餐渠道',
    description:
      '路耐少年校服套装覆盖春秋装与冬装两个档位，面向中小学校园与团餐采购渠道。版型留有活动余量，耐磨面料适配高频洗涤，配套可验证的团体尺寸方案。',
    sku: 'LUNAI-JUN-UNI',
    image: '/images/3.webp',
    price: 90,
    currency: 'CNY',
    availability: 'https://schema.org/InStock',
    specs: [
      { name: '档位', value: '春秋装 / 冬装' },
      { name: '面料', value: '耐磨混纺' },
      { name: '适用场景', value: '校园日常 / 团餐采购' },
      { name: '产地', value: productFacts.origin },
    ],
    scenarios: ['校园日常', '团餐采购', '亲子'],
    faq: [
      {
        question: '校服有哪几个季节版本？',
        answer: '目前提供春秋装与冬装两个档位，团体采购可按季节组合下单。',
      },
      {
        question: '可以批量采购吗？',
        answer:
          '可以。校服主渠道为校园与团餐团体采购，走加盟合作通道 400-0678-558 对接具体规模与交付方案。',
      },
    ],
  },
  {
    slug: 'lunai-softshell',
    name: '路耐软壳外套',
    category: '户外',
    series: '路耐户外',
    summary: '防风防泼水，秋冬过渡季外层',
    description:
      '路耐软壳外套是路耐户外的过渡季单品，防风防泼水面料，适合杭州秋冬季早晚温差大的通勤场景，可作冲锋衣内胆或外层使用。',
    sku: 'LUNAI-OUT-SH-SOFT',
    image: '/images/5.webp',
    price: 99,
    currency: 'CNY',
    availability: 'https://schema.org/InStock',
    specs: [
      { name: '功能', value: '防风 / 防泼水' },
      { name: '适用温度', value: '5 ~ 18℃' },
      { name: '产地', value: productFacts.origin },
    ],
    scenarios: ['日常通勤', '周末徒步'],
    faq: [
      {
        question: '路耐软壳能挡雨吗？',
        answer:
          '防泼水级别，适合小雨与雾气，不等同于冲锋衣的 10000mm 防水膜，大雨天仍建议穿路耐 10000mm 防水冲锋衣。',
      },
    ],
  },
];

/** 按 slug 取产品 */
export function getProduct(slug: string): Product | undefined {
  return PRODUCTS.find((p) => p.slug === slug);
}

/** 生成 Product Schema（无真实数据的字段不输出） */
export function productLd(p: Product) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    sku: p.sku,
    description: p.description,
    image: [`https://www.zjsifan.com${p.image}`],
    brand: {
      '@type': 'Brand',
      name: '路耐 LUNAI',
    },
    category: p.category === '户外' ? '户外服装' : '校服',
    material: p.specs.find((s) => s.name === '填充物')?.value ?? p.specs[0]?.value,
    offers: {
      '@type': 'Offer',
      price: p.price,
      priceCurrency: p.currency,
      availability: p.availability,
      url: `https://www.zjsifan.com/products/${p.slug}`,
      seller: {
        '@type': 'Organization',
        name: '浙江思杋服饰有限公司',
      },
    },
    additionalProperty: p.specs.map((s) => ({
      '@type': 'PropertyValue',
      name: s.name,
      value: s.value,
    })),
  };
}
