import type { AppModule } from './types';

/**
 * 应用注册中心（积木清单）
 *
 * ⭐ 新增一个应用的完整步骤：
 *   1) 在下面 APP_MODULES 数组加一条记录
 *   2) 建 src/app/<href 对应目录>/page.tsx 写页面
 *   3) 完成 —— 应用中心、导航入口、权限过滤会自动纳入
 *
 * 层级约定（2026-12-28）：
 *   layer: 'brand'     → L1 品牌层，游客可见。品牌资料、课程与自助配置，
 *                          不参与分类，整层作为一组呈现（category 留空）。
 *   layer: 'workbench' → L2 工作台层，登录后按角色解锁。
 *                          分类只有三类：经营 / 营销工具 / 系统。
 *
 * 参考实现见 src/app/apps/TEMPLATE.md
 */
export const APP_MODULES: AppModule[] = [
  // ───────────── L1 品牌层（游客可见，不分类） ─────────────
  {
    id: 'resources',
    name: '资源中心',
    shortDesc: '行业动态、升级日志与前沿资讯，对外发布的内容库',
    icon: '📰',
    href: '/resources',
    layer: 'brand',
    requiredRole: 'public',
    status: 'live',
    tags: ['资讯', '内容'],
  },
  {
    id: 'business-school',
    name: '商学院',
    shortDesc: '门店经营、选品与团队管理课程',
    icon: '🎓',
    href: '/business-school',
    layer: 'brand',
    requiredRole: 'public',
    status: 'live',
    tags: ['课程', '赋能'],
  },
  {
    id: 'configurator',
    name: '应用配置器',
    shortDesc: '按需组合系统模块，生成属于门店的方案',
    icon: '🧩',
    href: '/configurator',
    layer: 'brand',
    requiredRole: 'public',
    status: 'live',
    tags: ['配置'],
  },
  {
    id: 'digital-solution',
    name: '数字化方案',
    shortDesc: '校服与户外行业的数字化解决方案与核心能力总览',
    icon: '📈',
    href: '/tool/general-web',
    layer: 'brand',
    requiredRole: 'public',
    status: 'live',
    tags: ['数字化', '方案'],
  },

  // ───────────── L2 工作台层 · 经营 ─────────────
  {
    id: 'smart-retail',
    name: '智慧零售 3.0',
    shortDesc: '机构建制化、总部商城、多门店分销与团购核销收银一体化',
    icon: '🏪',
    href: '/admin',
    layer: 'workbench',
    category: '经营',
    requiredRole: 'admin',
    status: 'live',
    version: '3.0',
    tags: ['四流合一', '建制化管理', '数据看板'],
  },
  {
    id: 'members',
    name: '会员管理',
    shortDesc: '会员档案、等级权益、积分余额与交易流水',
    icon: '💎',
    href: '/admin/members',
    layer: 'workbench',
    category: '经营',
    requiredRole: 'admin',
    status: 'live',
    tags: ['会员体系', '积分'],
  },
  {
    id: 'orders',
    name: '订单管理',
    shortDesc: '全渠道订单归集、履约跟踪与售后处理',
    icon: '📋',
    href: '/admin/orders',
    layer: 'workbench',
    category: '经营',
    requiredRole: 'admin',
    status: 'live',
    tags: ['订单', '履约'],
  },
  {
    id: 'transactions',
    name: '交易明细',
    shortDesc: '收银流水、支付渠道与对账明细逐笔可查',
    icon: '💳',
    href: '/admin/transactions',
    layer: 'workbench',
    category: '经营',
    requiredRole: 'admin',
    status: 'live',
    tags: ['收银', '对账'],
  },
  {
    id: 'users',
    name: '用户与权限',
    shortDesc: '账号档案、角色分配与启用状态管理',
    icon: '👥',
    href: '/admin/users',
    layer: 'workbench',
    category: '经营',
    requiredRole: 'admin',
    status: 'live',
    tags: ['权限', '账号'],
  },
  {
    id: 'knowledge-base',
    name: 'AI 问答库',
    shortDesc: '产品资料与话术入库，供 AI 助手与客服统一调用',
    icon: '📚',
    href: '/admin/knowledge-base',
    layer: 'workbench',
    category: '经营',
    requiredRole: 'admin',
    status: 'live',
    tags: ['资料', '话术'],
  },
  {
    id: 'profile',
    name: '个人中心',
    shortDesc: '账号资料、会员权益、积分与充值',
    icon: '👤',
    href: '/profile',
    layer: 'workbench',
    category: '经营',
    requiredRole: 'member',
    status: 'live',
    tags: ['账号', '权益'],
  },

  // ───────────── L2 工作台层 · 营销工具 ─────────────
  {
    id: 'cover-generator',
    name: '封面生成器',
    shortDesc: '上传素材即可生成多尺寸封面图，支持智能排版',
    icon: '🎨',
    href: '/tool/cover-generator',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'live',
    tags: ['设计', '排版'],
  },
  {
    id: 'ai-copywriting',
    name: 'AI 文案生成',
    shortDesc: '按品类与人群生成多版本营销文案',
    icon: '✍️',
    href: '/tool/ai-copywriting',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'live',
    tags: ['文案', '种草'],
  },
  {
    id: 'forbidden-words',
    name: '违禁词检测',
    shortDesc: '广告法合规词库校验，降低平台处罚风险',
    icon: '🛡️',
    href: '/tool/forbidden-words',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'live',
    tags: ['合规', '风控'],
  },
  {
    id: 'title-gen',
    name: '标题生成',
    shortDesc: '基于卖点批量产出高点击标题',
    icon: '🏷️',
    href: '/tool/title-gen',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'live',
    tags: ['标题', '引流'],
  },
  {
    id: 'rewrite',
    name: '文案改写',
    shortDesc: '换风格改写，保持原意提升可读性',
    icon: '♻️',
    href: '/tool/rewrite',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'live',
    tags: ['改写'],
  },
  {
    id: 'short-video-caption',
    name: '短视频文案',
    shortDesc: '口播脚本与分镜建议，直接可用于拍摄',
    icon: '🎬',
    href: '/tool/short-video-caption',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'live',
    tags: ['短视频', '脚本'],
  },
  {
    id: 'ai-image-generation',
    name: 'AI 图片生成',
    shortDesc: '文生图与图生图，满足商品与场景素材需求',
    icon: '🖼️',
    href: '/tool/ai-image-generation',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'live',
    tags: ['生图', '素材'],
  },
  {
    id: 'video-generation',
    name: '视频生成',
    shortDesc: '短视频素材生成与导出',
    icon: '🎥',
    href: '/tool/video-generation',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'beta',
    tags: ['视频'],
  },
  {
    id: 'ai-assistant',
    name: 'AI 智能助手',
    shortDesc: '对话式经营顾问，基于知识库给出建议',
    icon: '🧠',
    href: '/tool/ai-assistant',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'coming',
    tags: ['对话', '顾问'],
  },
  {
    id: 'channel-partner',
    name: '渠道合作中心',
    shortDesc: '区域公司、店中店合作方在线协同与进度看板',
    icon: '🤝',
    href: '/partner',
    layer: 'workbench',
    category: '营销工具',
    requiredRole: 'member',
    status: 'coming',
    tags: ['加盟', '协同'],
  },

  // ───────────── L2 工作台层 · 系统 ─────────────
  {
    id: 'aux-material-erp',
    name: '辅料收发管理',
    shortDesc: '订单拆解辅料明细、采购下单、物流跟单与外协发料全程跟踪',
    icon: '📦',
    href: 'https://aux.zjsifan.com/',
    layer: 'workbench',
    category: '系统',
    requiredRole: 'public',
    status: 'live',
    version: '1.0',
    tags: ['辅料', '生产', '外协'],
    external: true,
  },
  {
    id: 'content-console',
    name: '内容中台',
    shortDesc: '多平台内容排期、母版工坊、发布闸门、数据看板与 GEO 引用监测',
    icon: '🗂',
    href: '/console',
    layer: 'workbench',
    category: '系统',
    requiredRole: 'ops',
    status: 'beta',
    version: '0.1',
    tags: ['排期', '工坊', '看板', 'GEO'],
  },
  {
    id: 'app-center',
    name: '应用中心',
    shortDesc: '全部系统模块的统一入口，新增模块即时上架',
    icon: '🚀',
    href: '/apps',
    layer: 'workbench',
    category: '系统',
    requiredRole: 'public',
    status: 'live',
    tags: ['模块', '入口'],
  },
];

/** 按 id 查找模块 */
export function getModuleById(id: string): AppModule | undefined {
  return APP_MODULES.find((m) => m.id === id);
}

/** 按分类分组（保持 APP_CATEGORY_ORDER 顺序） */
export function groupByCategory(
  modules: AppModule[]
): { category: string; items: AppModule[] }[] {
  const map = new Map<string, AppModule[]>();
  for (const m of modules) {
    if (!m.category) continue;
    const list = map.get(m.category) || [];
    list.push(m);
    map.set(m.category, list);
  }
  return Array.from(map.entries()).map(([category, items]) => ({
    category,
    items,
  }));
}
