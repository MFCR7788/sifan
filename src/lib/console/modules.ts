/**
 * 内容中台 · 模块注册表
 *
 * 中台是「同一仓库、同一部署、同一登录态」的一个路由前缀（/console/*），
 * 不是独立应用 —— 官网与后台共用同一套组件、类型与数据库。
 *
 * 这里登记 12 个模块（v2.0 规划）：
 *   M1 排期 / M2 工坊 / M3 素材 / M4 发布闸门 / M5 看板 / M6 GEO 监测
 *   M8 权限 / M9 通知 / M10 裂变 / M11 数据导入
 * （M7 门店数据已移出本期）
 *
 * 每个模块的 phase 字段标记实施阶段：
 *   'skeleton' = 骨架已就位，功能待建
 *   'active'   = 功能可用
 *   'planned'  = 仅登记，未开工
 *
 * 权限用 requiredRole 标注最低可见角色，与 src/lib/roles.ts 的三档一致。
 */

export type ConsolePhase = 'skeleton' | 'active' | 'planned';

export interface ConsoleModule {
  /** 模块编号，如 'M1' */
  id: string;
  /** 中文名 */
  name: string;
  /** 路由（相对 /console） */
  href: string;
  /** 一句话职责 */
  desc: string;
  /** 图标（emoji，避免引入图标库依赖） */
  icon: string;
  /** 所属分组 */
  group: '生产' | '数据' | '系统';
  /** 实施阶段 */
  phase: ConsolePhase;
  /** 最低可见角色 */
  requiredRole: 'admin' | 'ops' | 'member';
  /** 依赖的上游模块（如 M2 依赖 M3 素材） */
  dependsOn?: string[];
  /** 核心功能项（骨架页展示用） */
  features: string[];
}

export const CONSOLE_MODULES: ConsoleModule[] = [
  {
    id: 'M1',
    name: '内容排期',
    href: '/schedule',
    desc: '周排期视图，7 天 × 平台网格，一周主题一键铺排',
    icon: '🗓',
    group: '生产',
    phase: 'active',
    requiredRole: 'ops',
    dependsOn: ['M2'],
    features: [
      '✅ 周排期视图（7 天 × 9 平台网格，2026-12-28 上线；改期在 M2 条目里做）',
      '✅ 冲突检测（同平台同一小时 ≥2 条 / 已过计划时间未发）',
      '✅ 周主题（一周一主题，排期页顶部展示）',
      '✅ 批量生成排期（3 档内置周模板 + 自定义模板，母版池轮流铺 7 天，2026-12-28 上线）',
      '内容复用（历史一键克隆）',
      '节假日与活动日历',
    ],
  },
  {
    id: 'M2',
    name: '内容工坊',
    href: '/studio',
    desc: '母版 → 9 平台适配，编辑时实时 GEO 巡检',
    icon: '✍️',
    group: '生产',
    phase: 'active',
    requiredRole: 'ops',
    dependsOn: ['M3'],
    features: [
      '✅ 母版编辑器（钩子 / 关键数据 / 场景 / FAQ / 品牌锚点 / 正文）',
      '✅ GEO 实时巡检（8 项得分 + 不合格项修复建议）',
      '✅ 一次铺到 N 个平台（生成排期条目）',
      '平台适配引擎（按平台字数 / 标签上限改写）',
      'AI 辅助生成初稿',
      '品牌变量库（10000mm / 4 色 / 4 档券 全局引用）',
    ],
  },
  {
    id: 'M3',
    name: '素材库',
    href: '/assets',
    desc: '媒体上传、智能分类、全文检索、引用反查',
    icon: '🗃',
    group: '生产',
    phase: 'active',
    requiredRole: 'ops',
    features: [
      '✅ 素材登记（上传文件 ≤20MB 落盘 / 外链登记，2026-12-28 上线）',
      '✅ 分类字段（类型 / 产品 / 颜色 / 场景 / 平台 / 标签）与关键词检索',
      '✅ 引用反查（哪些内容条目引用了该素材）与挂载到条目',
      '智能分类（AI 自动打标）',
      '全文检索（OCR + 描述向量）',
      '素材包（9 图朋友圈包 / 品牌 4 色包 / 门头场景包）',
    ],
  },
  {
    id: 'M4',
    name: '发布闸门',
    href: '/publish',
    desc: '到点前 30 分钟提醒，人工 ≤90 秒确认后发布',
    icon: '🚦',
    group: '生产',
    phase: 'active',
    requiredRole: 'ops',
    dependsOn: ['M2'],
    features: [
      '✅ 闸门队列（已过点 / 30 分钟内 / 今天稍后 / 未定时 / 今日已发布分桶，2026-12-28 上线）',
      '✅ 发布包一键复制（标题 + 正文 + 标签）与打开发布后台',
      '✅ 发布状态机推进与发布链接回填（与 M1/M2 同一状态机）',
      '✅ 平台账号登记（只存账号 ID + 后台 URL，不存密码）',
      '到点提醒飞书推送（待 M9 通知中心接调度）',
    ],
  },
  {
    id: 'M5',
    name: '数据看板',
    href: '/dashboard',
    desc: '今日运营状态、发布效果、流量与转化',
    icon: '📊',
    group: '数据',
    phase: 'active',
    requiredRole: 'ops',
    features: [
      '✅ 今日运营状态（计划 / 已发布 / 待发布 / 失败 / 已过时未发，2026-12-28 上线）',
      '✅ 本周完成率、7 天柱状、分平台排期分布',
      '✅ GEO 平均分与低于 75 分告警、最近发布列表',
      '流量与到店转化（待接 M11 数据导入）',
      '团购核销与营收（待接 M11 数据导入）',
    ],
  },
  {
    id: 'M6',
    name: 'GEO 监测',
    href: '/geo',
    desc: '官网页面 GEO 体检、AI 平台引用率矩阵、未命中问法分析',
    icon: '🔍',
    group: '数据',
    phase: 'active',
    requiredRole: 'ops',
    features: [
      '✅ 官网页面体检（8 项 Checklist 实时扫描，2026-12-28 上线）',
      '每日自动探测（10 问 × N 平台）',
      '引用率矩阵热力图与趋势追踪',
      '未命中问法分析（反推该补哪类内容）',
      '关键词库管理',
      '同名干扰监测（路耐=汽车科技 / Lunai=Bioworks）',
      '实时探针（编辑页即时问 AI 会不会引用路耐）',
    ],
  },
  {
    id: 'M11',
    name: '数据导入',
    href: '/import',
    desc: '每日平台指标入库，统一口径',
    icon: '📥',
    group: '数据',
    phase: 'active',
    requiredRole: 'ops',
    features: [
      '✅ 每日平台指标导入（CSV/TSV 上传或 Excel 粘贴，2026-12-28 上线）',
      '✅ 字段映射与统一口径（中英文表头别名，日期/平台归一化）',
      '✅ 导入批次记录与逐行错误（同天同平台重复导入 = 覆盖）',
      '多平台接口自动拉取（待各平台开放授权）',
    ],
  },
  {
    id: 'M8',
    name: '权限管理',
    href: '/permissions',
    desc: '角色 × 功能 × 平台 三维可自定义矩阵',
    icon: '🔐',
    group: '系统',
    phase: 'skeleton',
    requiredRole: 'admin',
    features: [
      '角色管理器（新建 / 复制 / 重命名 / 实时预览菜单）',
      '可视化权限矩阵编辑器（角色 × 功能 × 平台）',
      '人员例外授权（按人临时追加平台权限）',
      '权限变更审计（旧值 / 新值快照）',
      '平台账号绑定（只存账号 ID + 后台 URL）',
      '平台模板配置（标题长度 / 标签数 / 图片规格）',
    ],
  },
  {
    id: 'M9',
    name: '通知中心',
    href: '/notifications',
    desc: '到点提醒、发布失败、GEO 异常 → 飞书 + 站内',
    icon: '🔔',
    group: '系统',
    phase: 'active',
    requiredRole: 'ops',
    features: [
      '✅ 到点发布提醒 + 过点未发提醒（飞书机器人 + 站内，2026-12-28 上线）',
      '✅ 发布失败 / 昨日数据未导入 / GEO 低分告警',
      '✅ 飞书 webhook 配置与测试推送、每 2 分钟自动调度',
      'GEO 引用率异常告警（待 M6 每日探测接入）',
    ],
  },
  {
    id: 'M10',
    name: '客户裂变',
    href: '/referral',
    desc: '已发布内容转分享物料，带参短链 + 海报',
    icon: '🔗',
    group: '系统',
    phase: 'planned',
    requiredRole: 'ops',
    features: [
      '分享短链生成（带来源参数）',
      '海报渲染（satori，不上官网机）',
      '裂变效果追踪',
    ],
  },
];

/** 分组顺序 */
export const CONSOLE_GROUPS: ConsoleModule['group'][] = ['生产', '数据', '系统'];

export function getConsoleModule(href: string): ConsoleModule | undefined {
  return CONSOLE_MODULES.find((m) => m.href === href);
}
