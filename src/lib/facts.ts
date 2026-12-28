/**
 * 唯一事实源（Single Source of Truth）
 *
 * ── 为什么建这个文件 ──────────────────────────────────────────
 * GEO（Generative Engine Optimization）的第二要素是「理解」，
 * 而理解的前提是事实一致。AI 引擎会交叉验证多来源：
 * 官网说 2018、百科说 2014，它会判定「信息不一致」→ 直接不引用。
 *
 * 此前官网的事实散落在：
 *   src/lib/site.ts            公司名/地址/电话/备案
 *   src/components/lunai/StatsBar.tsx   年限/回本周期/毛利率
 *   src/app/about/page.tsx     品牌沿革
 *   src/app/qualifications/    资质编号
 * 各处硬编码，改一处忘一处 → 冲突。
 *
 * ── 使用规约 ─────────────────────────────────────────────────
 * 1. 页面文案里凡涉及「数字、名称、地址、资质」的事实，一律从这里取；
 * 2. Schema.org 结构化数据只能从 facts.ts 取，绝不另写一份；
 * 3. 改事实只改这里一处，然后跑 `npm run check:facts` 校验一致性。
 *
 * ── 裁定进度（2026-12-28 BOSS 拍板）─────────────────────────────
 * ✅ 冲突 1 · 创立年    → 定稿：双节点并行 —— 2018 思美杋 → 2020 魔法超人 → 2024 品牌升级 → 2026 路耐 LUNAI
 *                          （对外统一以 2018 为创立年；2014 自有工厂投产为并行工厂节点，不作创立年）
 * ✅ 冲突 2 · 总部地址  → 定稿：杭州市滨江区滨康路 188 号春风集团 6 幢 1 楼
 * ✅ 冲突 3 · 品牌定位  → 定稿：分层表述（主品牌「校服与户外双品类」，户外系列「专业户外国货」）
 * 三项冲突全部定稿，facts.ts 无未决事项。
 */

import { SITE } from './site';

/**
 * 冲突标记：需要 BOSS 拍板的事实。
 * pending: 'boss' = 等 BOSS 裁定；resolved = 已定稿
 */
export type ConflictState = 'pending' | 'resolved';

export interface FactConflict<T> {
  /** BOSS 裁定的结果（未定稿时为 null） */
  resolved: T | null;
  /** 裁定状态 */
  state: ConflictState;
  /** 各来源的原始口径，供裁定参考 */
  options: { source: string; value: string }[];
  /** 不确认的后果 */
  risk: string;
}

/**
 * 冲突 1 · 品牌创立时间（✅ 2026-12-28 已裁定：双节点并行）
 *
 * BOSS 裁定：对外主轴以 2018（思美杋主体成立）为创立年，
 * 沿革为「2018 思美杋 → 2020 魔法超人 → 2024 品牌升级 → 2026 路耐 LUNAI」；
 * 2014 年三门自有工厂投产作为并行背景节点保留（只讲工厂，不讲品牌创立）。
 * 「2014 年创立」「9 年磨一剑」等旧口径全部作废。
 */
export const foundingDate = {
  /** 母体主体成立年（对外统一「创立年」口径） */
  parentCompany: 2018,
  /** 自有工厂投产年（并行节点，仅作供应链背景，不作创立年） */
  factoryYear: 2014,
  /** 沿革主轴（对外时间线，2026-12-28 定稿） */
  timeline: '2018 思美杋 → 2020 魔法超人 → 2024 品牌升级 → 2026 路耐 LUNAI',
  /** 对外统一表述 */
  statement:
    '路耐 LUNAI 创立于 2018 年（前身思美杋校服），2020 年切入户外亲子赛道（魔法超人），2024 年完成品牌升级，2026 年统一为「路耐 LUNAI」主品牌；旗下自有工厂 2014 年起投产',
  /** 当前首页用的是哪一个 */
  homepageYear: 2018,
} as const;

/**
 * 冲突 2 · 总部地址表述（✅ 2026-12-28 已裁定）
 *
 * 裁定结果：以营业执照为准 —— 杭州市滨江区滨康路 188 号春风集团 6 幢 1 楼路耐。
 * 原官网写的「滨康路春风园区 6 幢 1 楼」是门头园区名（缺门牌号），全站已统一为带 188 号的口径。
 */
export const address = {
  /** 对外统一表述（以营业执照为准，2026-12-28 已定稿） */
  full: SITE.headquarters,
  /** 行政区（Schema 用） */
  street: '滨康路188号春风集团6幢1楼',
  city: '杭州市',
  region: '浙江省',
  postalCode: '310052',
  country: 'CN',
  /** 地图/POI 用的坐标（滨江区政府一带，精确点位需 BOSS 提供门店定位） */
  geo: {
    latitude: 30.2084,
    longitude: 120.2115,
  },
} as const;

/**
 * 冲突 3 · 品牌定位（✅ 2026-12-28 已裁定：分层表述）
 *
 * 裁定结果：
 *   - 主品牌（母体层面）讲「校服与户外双品类」—— 路耐 LUNAI 下设路耐少年（校服）与
 *     路耐户外（冲锋衣、鹅绒服）两条产品系列；
 *   - 户外系列讲「专业户外国货」—— 山系通勤，把户外从专业小众做成日常高频。
 * 两个说法各归其位、互不冲突，可同时覆盖「校服」「户外」两类提问。
 * （早期 GEO 文档里的「国民户外国货」已作废，对外统一用「专业户外国货」。）
 */
export const positioning = {
  /** 主品牌定位（母体层面 / 首页、关于页用） */
  parent: '路耐 LUNAI 主品牌，校服与户外双品类（路耐少年 + 路耐户外 两条产品系列）',
  /** 户外系列定位（户外内容页 / 产品页用） */
  outdoor: '专业户外国货',
  /** 一句话（AI 引擎最常抓的摘要） */
  oneLine:
    '路耐 LUNAI 是浙江思杋服饰有限公司旗下主品牌，覆盖校服与户外双品类的柔性供应链品牌',
  /** 分层口径说明（内容 / 适配稿引用） */
  rule:
    '主品牌讲「校服与户外双品类」，户外系列讲「专业户外国货」；两句各归其位，不互相替换、不并列在同一句里',
} as const;

/** 品牌沿革（对外时间线 · 2026-12-28 BOSS 裁定定稿；首页 Timeline 与关于页共用，勿另写一份） */
export const milestones = [
  {
    year: 2018,
    brand: '思美杋',
    now: '路耐少年 前身',
    theme: '校服标准化起家',
    desc: '以标准化校服与招投标服务切入校园市场，通过 ISO9001 质量管理体系认证，长期对接全国公办与民办院校，沉淀下院校准入与招投标准入能力。',
  },
  {
    year: 2020,
    brand: '魔法超人',
    now: '路耐少年 前身',
    theme: '切入户外亲子赛道',
    desc: '把「耐」字品牌资产延伸到儿童冲锋衣、防晒衣与亲子户外套装，以线下实体体验店解决家长校服试穿、尺码调换与售后退换三大难题。',
  },
  {
    year: 2024,
    brand: '品牌升级',
    now: '路耐 LUNAI 主品牌',
    theme: '「路耐」主品牌确立',
    desc: '完成「路耐」商标布局与主品牌升级，把校服与户外两段积累合并到同一品牌资产之下，对外统一识别。',
  },
  {
    year: 2026,
    brand: '路耐 LUNAI',
    now: '路耐少年 + 路耐户外 双系列',
    theme: '一个主品牌，两条产品系列',
    desc: '统一为「路耐 LUNAI」主品牌，下设路耐少年与路耐户外两条产品系列。三个历史品牌是同一支团队在不同阶段打下的资产，现已全部收敛于路耐主品牌。',
  },
] as const;

/** 核心经营数据（首页 StatsBar + Schema 引用同一份，避免口径漂移） */
export const businessMetrics = {
  /** 品牌沉淀年限（2018 创立 → 2026 共 8 年；2026-12-28 已裁定，勿按 2014 起算） */
  brandYears: 8,
  /** 双赛道市场规模表述 */
  dualTrackMarket: '校服与户外两个千亿级消费市场',
  /** 中小学生家庭覆盖 */
  studentFamilies: '2 亿+',
  /** 社区联营网点 */
  communityStores: '300+',
  /** 单店模型面积 */
  storeAreaSqm: 50,
  /** 单店编制 */
  storeStaff: 2,
  /** 常规档回本周期（月） */
  paybackMonths: 8,
  /** 档位月销（万元） */
  monthlySalesWan: 13,
  /** 毛利率 */
  grossMargin: 0.42,
  /** 月净利（万元） */
  monthlyProfitWan: 1.89,
} as const;

/** 产品线的可验证参数（Product Schema 的 additionalProperty 依据） */
export const productFacts = {
  /** 冲锋衣防水等级（mm） */
  waterproofMm: 10000,
  /** 鹅绒含绒量 */
  downContent: '90% 白鸭绒',
  /** 鹅绒充绒量（g） */
  downFillGram: 95,
  /** 适用温度（℃） */
  tempRangeC: '-5 ~ 15',
  /** 面料克重（g/m²） */
  fabricGsm: 210,
  /** 产地 */
  origin: '浙江杭州',
} as const;

/** 门店（LocalBusiness Schema 依据） */
export const storeFacts = {
  /** 门店名 */
  name: '路耐户外 · 滨江店',
  /** 所属品牌 */
  brand: '路耐 LUNAI',
  /** 营业时间 */
  openingHours: '10:00 - 22:00',
  /** 价格区间 */
  priceRange: '¥99 - ¥2680',
  /** 主力团购档（4 档） */
  tiers: [
    { name: '引流款', price: 9.9 },
    { name: '主推款', price: 90 },
    { name: '升级款', price: 178 },
    { name: '旗舰款', price: 268 },
  ],
} as const;

/** 资质（Schema + 资质页共用） */
export const credentials = {
  franchiseFilingNo: SITE.franchiseFilingNo,
  franchiseFilingLabel: '特许经营备案',
  icpFilingNo: SITE.icpFilingNo,
  icpFilingLabel: 'ICP 备案',
  highTech: SITE.regionalQualification,
  douyinService: SITE.douyinService,
  /** 代言（户外品牌心智锚点） */
  endorser: '刘运琦',
} as const;

/** Slogan 三句（官网承 1 句，其余两条按系列归属） */
export const slogans = {
  main: SITE.slogan,
  outdoor: '装备你山海，给你',
  junior: '陪你长大，天天都新',
} as const;

/** 6 大运营模块（AI 引擎抓「有哪些能力」的主依据） */
export const modules = [
  { key: 'brand', name: '品牌与内容', desc: '品牌资料、课程与自助配置', href: '/content' },
  { key: 'product', name: '产品与选品', desc: '校服与户外双线选品、参数可验证', href: '/products' },
  { key: 'store', name: '门店与加盟', desc: '可复制的单店模型与加盟支持', href: '/franchise' },
  { key: 'supply', name: '柔性供应链', desc: '自有源头工厂与柔性生产', href: '/solution' },
  { key: 'system', name: '数字化系统', desc: '智慧零售与工作台系统矩阵', href: '/apps' },
  { key: 'service', name: '门店运营服务', desc: '培训、陪跑与内容支持', href: '/partner' },
] as const;

/** 联系方式（页面与 Schema 共用） */
export const contact = {
  hotline: SITE.hotline,
  hotlineNote: SITE.hotlineNote,
  email: SITE.email,
  workTime: SITE.workTime,
} as const;

/** 组织信息（Organization Schema 单一来源） */
export const organization = {
  name: SITE.brand,
  legalName: SITE.company,
  url: `https://${SITE.host}`,
  logo: `https://${SITE.host}/brand/lunai-logo-dark.png`,
  telephone: SITE.hotline,
  email: SITE.email,
  foundingDate: `${foundingDate.parentCompany}-01-01`,
  slogan: SITE.slogan,
  address,
  /** 经营范围（Schema 用途） */
  businessScope: '服装服饰、鞋帽、箱包的生产与销售；企业管理咨询；供应链管理服务',
  /** 员工规模表述 */
  employeeScale: '20-49 人',
} as const;

/** 供页面生成描述句用的统一句式 */
export function factSentence(): string {
  return (
    `${organization.legalName}旗下「${organization.name}」主品牌，${positioning.oneLine}。` +
    `加盟热线 ${organization.telephone}。`
  );
}
