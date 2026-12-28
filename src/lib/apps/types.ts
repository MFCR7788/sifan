/**
 * 应用层「积木」类型定义
 *
 * 设计原则：一个应用 = 一条注册记录 + 一个页面目录。
 * 新增应用不需要改动任何框架代码，只需：
 *   1) 在 registry.ts 里加一条 AppModule
 *   2) 建 src/app/<模块路由>/page.tsx
 * 应用中心、导航、权限过滤会自动纳入新模块。
 *
 * 2026-12-28 结构调整：引入「层」的概念，把品牌站与工作台分开。
 *   L1 品牌层 —— 游客可见，是品牌官网的内容与入口（资源中心、商学院…）
 *   L2 工作台层 —— 登录后可见，是 SaaS 能力（AI 工具、管理模块…）
 * 分类只表达「用途」，访问身份由 requiredRole 单独标注，两者不再混在一张卡上。
 */

/** 生命周期状态 */
export type AppStatus = 'live' | 'beta' | 'coming';

/**
 * 用途分类（3 类）
 *   经营     —— 管理模块与会员个人中心
 *   营销工具 —— AI 营销生产力工具
 *   系统     —— 独立部署的系统与外链入口
 */
export type AppCategory = '经营' | '营销工具' | '系统';

/** 所属层级 */
export type AppLayer = 'brand' | 'workbench';

/**
 * 访问所需角色档位。
 * 服务端已升级为 users.role 三档（admin / ops / member），此处的三档只是
 * 前端展示用的「门槛」声明，实际放行由服务端鉴权决定。
 */
export type AppRole = 'admin' | 'ops' | 'member' | 'public';

export interface AppModule {
  /** 唯一标识（英文短横线），用于路由与埋点 */
  id: string;
  /** 模块名 */
  name: string;
  /** 一句话说明，展示在卡片上 */
  shortDesc: string;
  /** 图标（emoji 或短字符），用于卡片视觉 */
  icon: string;
  /** 入口路由 */
  href: string;
  /** 所属层级：品牌层 / 工作台层 */
  layer: AppLayer;
  /**
   * 所属分类。
   * 品牌层模块不分类（整层作为一组呈现），故此字段可空；
   * 工作台层模块必须落在「经营 / 营销工具 / 系统」三类之一。
   */
  category?: AppCategory;
  /** 访问所需角色 */
  requiredRole: AppRole;
  /** 生命周期状态 */
  status: AppStatus;
  /** 版本号 */
  version?: string;
  /** 标签，用于卡片副标题 */
  tags?: string[];
  /** 是否外部链接（新窗口打开） */
  external?: boolean;
}

/** 模块状态的中文标签与配色 */
export const APP_STATUS_META: Record<
  AppStatus,
  { label: string; className: string }
> = {
  live: { label: '已上线', className: 'border-gold/30 text-gold/85 bg-gold/[0.08]' },
  beta: { label: '公测中', className: 'border-sky-400/30 text-sky-300/90 bg-sky-400/[0.08]' },
  coming: { label: '规划中', className: 'border-white/12 text-mist/55 bg-white/[0.04]' },
};

/** 访问门槛的中文说明（卡片上直接标注，避免用户猜） */
export const APP_ROLE_META: Record<
  AppRole,
  { label: string; hint: string }
> = {
  public: { label: '公开', hint: '无需登录' },
  member: { label: '登录可用', hint: '需登录后访问' },
  ops: { label: '运营', hint: '需运营及以上角色' },
  admin: { label: '管理员', hint: '需管理员权限' },
};

/** 分类的展示顺序 */
export const APP_CATEGORY_ORDER: AppCategory[] = [
  '经营',
  '营销工具',
  '系统',
];

/** 层的展示顺序 */
export const APP_LAYER_ORDER: AppLayer[] = ['brand', 'workbench'];

/** 层的展示元信息 */
export const APP_LAYER_META: Record<
  AppLayer,
  { title: string; subtitle: string }
> = {
  brand: {
    title: '品牌内容与入口',
    subtitle: '面向访客开放的品牌资料、课程与自助配置',
  },
  workbench: {
    title: '工作台',
    subtitle: '登录后按角色解锁的经营与营销工具',
  },
};
