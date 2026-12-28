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
 * ✅ 冲突 2 · 总部地址  → 定稿：杭州市滨江区滨康路 188 号春风集团 6 幢 1 楼
 * ✅ 冲突 3 · 品牌定位  → 定稿：分层表述（主品牌「校服与户外双品类」，户外系列「专业户外国货」）
 * ⏳ 冲突 1 · 创立年    → 仍待 BOSS 裁定（2018 主体成立 / 2014 工厂投产 双节点），暂保持 8 年口径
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
 * 冲突 1 · 品牌创立时间（⏳ 仍待 BOSS 裁定）
 *
 * GEO 战略/执行清单口径为 2014（户外子品牌「9 年磨一剑」），
 * 官网首页 StatsBar 口径为 2018（思美杋主体起家，「8 年品牌沉淀」）。
 * 两者相差 4 年，很可能是「母体成立」与「户外品牌创立」两个不同节点。
 *
 * 建议表述（若 BOSS 采纳）：
 *   母体「思美杋」2018 年成立；路耐户外品牌 2014 年起步。
 * 这样既真实又同时覆盖 AI 引擎的两个问法。
 */
export const foundingDate = {
  /** ⏳ 待裁定（当前无字面量时必须保留「待裁定」三字，供 check:facts 识别） */
  /** 母体主体成立年 */
  parentCompany: 2018,
  /** 户外子品牌创立年 */
  outdoorBrand: 2014,
  /** 对外统一表述（裁定后定稿） */
  statement:
    '路耐品牌源自 2014 年创立的户外自有工厂，2026 年收敛为「路耐 LUNAI」主品牌',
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

/** 品牌沿革（用于 About 页与 Organization.slogan） */
export const milestones = [
  { year: 2014, title: '自有工厂起步', desc: '三门自有工厂投产，专注冲锋衣与鹅绒服代工与自营' },
  { year: 2018, title: '思美杋主体成立', desc: '浙江思美杋服饰有限公司成立，校服业务启动' },
  { year: 2021, title: '路耐户外品牌化', desc: '从代工转向自有品牌「路耐户外」' },
  { year: 2024, title: '少年系列成形', desc: '校服业务整合为「路耐少年」，进入校园与团餐渠道' },
  { year: 2026, title: '主品牌收敛', desc: '两系列统一为「路耐 LUNAI」主品牌，运营主体更名为浙江思杋服饰有限公司' },
] as const;

/** 核心经营数据（首页 StatsBar + Schema 引用同一份，避免口径漂移） */
export const businessMetrics = {
  /** 品牌沉淀年限（对外统一按母体口径，裁定前保持 8） */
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
