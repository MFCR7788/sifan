/**
 * 内容中台 · 平台注册表
 *
 * 9 个分发平台，按《路耐内容中台_需求规格说明书_v2.0》M2「适配输出」表落地。
 * 需求文档该表把「美团/点评」写成一行、「高德/百度/腾讯」写成一行；
 * 这里拆成 meituan / dianping / poi 三个键，凑齐运营口径的「9 平台」，
 * 也使「平台 × 功能」权限矩阵能按平台粒度授权。
 *
 * ⚠️ 平台键一旦写入 content_entries.platform 就不要改名（数据在库），
 *    要调整只改 label / spec 字段。
 */

export interface PlatformSpec {
  /** 平台键（入库值） */
  key: string;
  /** 中文名 */
  label: string;
  /** 平台图标（emoji，仅用于中台内部列表，不对外） */
  icon: string;
  /** 成品形态 */
  form: string;
  /** 成品规格（字数/时长/标签数） */
  spec: {
    /** 正文字数上限（0 = 不限） */
    maxChars: number;
    /** 推荐字数区间 */
    idealChars?: [number, number];
    /** 话题标签数上限 */
    maxHashtags: number;
    /** 配图/分镜位数 */
    mediaCount?: number;
    /** 时长（秒），视频类平台 */
    durationSec?: number;
  };
  /** 归属组：视频 / 图文 / 本地生活 / 地图 POI */
  group: '视频' | '图文' | '本地生活' | '地图POI';
  /**
   * 平台发布后台默认地址（M4 发布闸门「跳转发布」用）。
   * 平台改版可能让链接失效 —— 失效时在 /console/publish 的「平台账号」里
   * 给该平台配置一条 publishUrl 覆盖默认值，不用改代码。
   */
  publishUrl?: string;
  /** 无网页发布入口时的说明（例如朋友圈只能手机端发） */
  publishNote?: string;
}

export const PLATFORMS: PlatformSpec[] = [
  {
    key: 'douyin',
    label: '抖音',
    icon: '🎵',
    form: '26s 分镜 + 9 标签 + 4 档券',
    spec: { maxChars: 500, maxHashtags: 9, mediaCount: 1, durationSec: 26 },
    group: '视频',
    publishUrl: 'https://creator.douyin.com/creator-micro/content/upload',
  },
  {
    key: 'xiaohongshu',
    label: '小红书',
    icon: '📕',
    form: '800-1000 字 + 9 图位说明 + 11 标签',
    spec: { maxChars: 1000, idealChars: [800, 1000], maxHashtags: 11, mediaCount: 9 },
    group: '图文',
    publishUrl: 'https://creator.xiaohongshu.com/publish/publish',
  },
  {
    key: 'shipinhao',
    label: '视频号',
    icon: '📺',
    form: '10s + 5-7 标签 + 公众号卡片',
    spec: { maxChars: 200, maxHashtags: 7, mediaCount: 1, durationSec: 10 },
    group: '视频',
    publishUrl: 'https://channels.weixin.qq.com/platform/post/create',
  },
  {
    key: 'wechat_mp',
    label: '公众号',
    icon: '📰',
    form: '2000+ 字 8 章节',
    spec: { maxChars: 20000, idealChars: [2000, 5000], maxHashtags: 0 },
    group: '图文',
    publishUrl: 'https://mp.weixin.qq.com/',
  },
  {
    key: 'weibo',
    label: '微博',
    icon: '🌐',
    form: '200 字 + 9 标签 + 9 预设回复',
    spec: { maxChars: 200, maxHashtags: 9 },
    group: '图文',
    publishUrl: 'https://weibo.com/',
  },
  {
    key: 'moments',
    label: '朋友圈',
    icon: '💬',
    form: '100 字 + 评论互动引导 + 9 图',
    spec: { maxChars: 100, maxHashtags: 0, mediaCount: 9 },
    group: '图文',
    publishNote: '手机端朋友圈手动发布（无网页后台）',
  },
  {
    key: 'meituan',
    label: '美团',
    icon: '🍜',
    form: '5 条 Q&A',
    spec: { maxChars: 0, maxHashtags: 0, mediaCount: 5 },
    group: '本地生活',
    publishUrl: 'https://ecom.meituan.com/',
  },
  {
    key: 'dianping',
    label: '大众点评',
    icon: '⭐',
    form: '5 条 Q&A',
    spec: { maxChars: 0, maxHashtags: 0, mediaCount: 5 },
    group: '本地生活',
    publishUrl: 'https://e.dianping.com/',
  },
  {
    key: 'poi',
    label: '地图 POI',
    icon: '📍',
    form: '高德 / 百度 / 腾讯 POI 完整字段',
    spec: { maxChars: 0, maxHashtags: 0, mediaCount: 3 },
    group: '地图POI',
    publishNote: '高德 / 百度 / 腾讯地图商户平台各自标注',
  },
];

export const PLATFORM_MAP: Record<string, PlatformSpec> = Object.fromEntries(
  PLATFORMS.map((p) => [p.key, p])
);

export function getPlatform(key: string): PlatformSpec | undefined {
  return PLATFORM_MAP[key];
}

export function isPlatformKey(key: string): boolean {
  return key in PLATFORM_MAP;
}

/** 平台键 → 中文名（未知键原样返回，避免旧数据渲染成空白） */
export function platformLabel(key: string): string {
  return PLATFORM_MAP[key]?.label ?? key;
}
