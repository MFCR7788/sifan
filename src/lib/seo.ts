import type { Metadata } from 'next';
import { SITE } from './site';
import { businessMetrics } from './facts';

/**
 * 页面级 SEO 元数据工厂
 *
 * 背景：全站 41 个页面曾共用 layout.tsx 的一个 title/description，
 * AI 引擎无法区分页面主题 → 抓到了也不知道是什么页面。
 * 现在每个公开页导出自己的 metadata，title 唯一、description 含可验证事实。
 *
 * 规约：
 *   title       = {页面主题} · 路耐 LUNAI
 *   description = 80-120 字，首句含可验证事实（数字/名称/地址）
 *   canonical  = 站内绝对地址，避免重复内容
 */

const BASE_TITLE = '路耐 LUNAI';
const SITE_URL = `https://${SITE.host}`;

/** 页面主题表：集中维护，避免各页写散 */
export const PAGE_SEO = {
  home: {
    title: `路耐 LUNAI · 校服与户外双品类 | 一件路耐`,
    description:
      '浙江思杋服饰有限公司旗下「路耐 LUNAI」主品牌，下设路耐少年（校服）与路耐户外（冲锋衣、鹅绒服）两条产品系列。自有源头工厂、50㎡ 双品类单店模型、8 个月回本。加盟热线 400-0678-558。',
  },
  about: {
    title: `关于路耐 · 品牌沿革与母公司 | 路耐 LUNAI`,
    description:
      `路耐 LUNAI 是浙江思杋服饰有限公司旗下主品牌。2018 年思美杋校服起家，2020 年推出魔法超人，2024 年完成品牌升级，2026 年统一为「路耐 LUNAI」主品牌（自有工厂 2014 年起投产）。覆盖校服与户外双品类，${businessMetrics.brandYears} 年品牌沉淀。`,
  },
  solution: {
    title: `运营模式 · 六大模块与柔性供应链 | 路耐 LUNAI`,
    description:
      '路耐自有源头工厂 + 柔性供应链 + 数字化系统的完整运营模式。覆盖品牌内容、产品选品、门店加盟、柔性供应链、数字化系统、门店运营服务六大模块，支持 50㎡ 双品类单店模型落地。',
  },
  qualifications: {
    title: `资质背书 · 特许经营备案与高新技术认定 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 具备特许经营备案 1330100112500649、ICP 备案浙 B2-20250051、杭州滨江区高新技术企业认定、抖音企业号官方服务商四项资质，办公地址位于杭州市滨江区滨康路 188 号春风集团 6 幢 1 楼。',
  },
  franchise: {
    title: `加盟合作 · 50㎡ 双品类单店模型 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 加盟合作：2 人编制、50㎡ 店型、错峰主推校服与户外双品类，常规档 8 个月回本（月销 13 万、毛利率 42%、月净利 1.89 万）。加盟热线 400-0678-558。',
  },
  contact: {
    title: `联系我们 · 加盟与商务咨询 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 加盟与商务咨询通道。加盟热线 400-0678-558，邮箱 229888777@qq.com，工作时间周一至周五 9:00-18:00。总部地址：杭州市滨江区滨康路 188 号春风集团 6 幢 1 楼。',
  },
  content: {
    title: `品牌内容 · 资源中心与商学院 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 品牌内容中心：行业动态与升级日志、门店经营与选品课程、系统自助配置、数字化解决方案总览，共 4 项内容面向访客开放，无需登录即可浏览。',
  },
  apps: {
    title: `工作台 · 经营与营销工具 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 工作台：经营模块、营销工具与系统能力共 18 个应用，登录后按角色解锁。含会员管理、订单与交易、AI 文案与视频生成、辅料收发管理等模块。',
  },
  products: {
    title: `产品库 · 校服与户外双线产品参数 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 产品库：校服与户外双线产品参数可验证。冲锋衣防水 10000mm、90% 白鸭绒 95g 充绒量、210g/m² 面料，产地浙江杭州，适用温度 -5℃ 至 15℃。',
  },
  stores: {
    title: `门店网络 · 杭州滨江旗舰店 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 门店网络：杭州滨江店位于杭州市滨江区滨康路 188 号春风集团 6 幢 1 楼，营业时间 10:00-22:00，提供 4 档团购套餐，价格区间 99-2680 元。',
  },
  resources: {
    title: `资源中心 · 行业动态与升级日志 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 资源中心：对外公开发布的行业动态、产品升级日志与前沿资讯，内容可检索、可分类、可持续更新。',
  },
  businessSchool: {
    title: `商学院 · 门店经营与选品课程 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 商学院：门店经营、选品与团队管理课程，覆盖双品类错峰主推、货品结构、导购话术与运营排期，供加盟商与门店团队系统学习。',
  },
  configurator: {
    title: `应用配置器 · 按需组合系统模块 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 应用配置器：按门店需求组合系统模块，生成属于门店方的数字化方案配置清单，支持校服与户外双品类差异化配置。',
  },
  generalWeb: {
    title: `数字化方案 · 校服与户外行业解决方案 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 数字化解决方案总览：面向校服与户外行业的数字化能力，覆盖柔性供应链、智慧零售、会员运营与内容生产四大核心能力。',
  },
  pricing: {
    title: `定价与加盟政策 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 加盟与产品价格说明：4 档团购套餐覆盖 99-2680 元区间，含引流款、主推款、升级款与旗舰款，加盟费用与支持范围详见页面正文。',
  },
  partner: {
    title: `渠道合作 · 品牌授权与渠道拓展 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 渠道合作：开放品牌授权与区域渠道合作，支持校园渠道、团餐渠道与社区联营体系三种合作方式，合作咨询 400-0678-558。',
  },
  manual: {
    title: `操作手册 · 系统使用指南 | 路耐 LUNAI`,
    description:
      '路耐 LUNAI 操作手册：智慧零售系统与工作台各模块的使用指南，含门店收银、会员运营、商品管理与多平台发布的标准动作。',
  },
  login: {
    title: `系统登录 · 路耐工作台`,
    description: '登录路耐 LUNAI 工作台，按角色解锁经营模块、营销工具与系统能力。',
  },
  register: {
    title: `注册账号 · 路耐 LUNAI`,
    description: '注册路耐 LUNAI 账号，注册后自动解锁工作台中面向会员的营销工具与个人中心。',
  },
} as const;

export type PageSeoKey = keyof typeof PAGE_SEO;

/**
 * 生成页面 metadata
 *
 * @param key    PAGE_SEO 中的键
 * @param path   站内路径（用于 canonical）
 * @param extra  附加字段（如 noindex）
 */
export function buildMetadata(
  key: PageSeoKey,
  path: string,
  extra?: Partial<Metadata>
): Metadata {
  const entry = PAGE_SEO[key];
  const url = `${SITE_URL}${path}`;

  return {
    title: entry.title,
    description: entry.description,
    alternates: { canonical: url },
    openGraph: {
      title: entry.title,
      description: entry.description,
      url,
      siteName: BASE_TITLE,
      locale: 'zh_CN',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: entry.title,
      description: entry.description,
    },
    ...extra,
  };
}

/**
 * 生成页面的 JSON-LD 节点（WebPage + BreadcrumbList）
 *
 * 与 buildMetadata 配套使用：metadata 管「搜索结果怎么显示」，
 * JSON-LD 管「AI 引擎怎么理解这块内容」。
 */
export function pageLd(key: PageSeoKey, path: string) {
  const entry = PAGE_SEO[key];
  const name = entry.title.split(' · ')[0];
  const crumb = [
    { name: '首页', href: '/' },
    ...(path !== '/' ? [{ name, href: path }] : []),
  ];

  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name,
      description: entry.description,
      url: `${SITE_URL}${path}`,
      inLanguage: 'zh-CN',
      isPartOf: {
        '@type': 'WebSite',
        name: BASE_TITLE,
        url: SITE_URL,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumb.map((it, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: it.name,
        item: `${SITE_URL}${it.href}`,
      })),
    },
  ];
}
