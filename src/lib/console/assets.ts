/**
 * 内容中台 · M3 素材库 纯函数与常量（校验 / 存储路径 / 类型判定）
 *
 * 存储策略：上传文件落盘到 <cwd>/uploads/assets/<id>.<ext>，
 * 由 /api/console/content/assets/:id/file 读取返回。
 * 选择落盘而不是对象存储的原因：生产机没有 COZE_BUCKET 凭证，
 * 且部署脚本只覆盖 .next 与 public，uploads/ 目录在多次部署间保持不变。
 *
 * ⚠️ 上传目录在 .gitignore 里排除；本地开发上传的文件不会进仓库。
 */

import path from 'path';
import { isPlatformKey } from './platforms';

/** 上传大小上限：20MB（图片 / 短视频足够，再大请走外链） */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export const ALLOWED_UPLOAD_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
};

export type AssetKind = 'image' | 'video' | 'doc';

export function kindOfMime(mime: string): AssetKind {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  return 'doc';
}

export function isAssetKind(v: unknown): v is AssetKind {
  return v === 'image' || v === 'video' || v === 'doc';
}

/** 上传文件落盘目录（可用 ASSET_UPLOAD_DIR 覆盖） */
export function assetStorageDir(): string {
  return process.env.ASSET_UPLOAD_DIR || path.join(process.cwd(), 'uploads', 'assets');
}

/** storageKey 白名单校验：<uuid>.<ext>，防目录穿越 */
export function isSafeStorageKey(key: string): boolean {
  return /^[a-zA-Z0-9-]{8,64}\.[a-z0-9]{2,5}$/.test(key);
}

export interface AssetInput {
  title?: string;
  kind?: AssetKind;
  url?: string | null;
  product?: string | null;
  color?: string | null;
  scene?: string | null;
  platform?: string | null;
  tags?: string[];
  note?: string | null;
}

function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export type Result<T> = { ok: true; data: T } | { ok: false; message: string };

/** 素材元数据校验（JSON 登记 / PATCH 都用这一套） */
export function validateAsset(raw: unknown, opts: { partial: boolean }): Result<AssetInput> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, message: '请求体必须是对象' };
  }
  const src = raw as Record<string, unknown>;
  const errs: string[] = [];
  const out: AssetInput = {};

  if ('title' in src) {
    if (typeof src.title !== 'string' || !src.title.trim()) errs.push('title 不能为空');
    else if (src.title.trim().length > 200) errs.push('title 不能超过 200 字');
    else out.title = src.title.trim();
  } else if (!opts.partial) {
    errs.push('title 必填');
  }

  if ('kind' in src) {
    if (!isAssetKind(src.kind)) errs.push('kind 只能是 image / video / doc');
    else out.kind = src.kind;
  }

  if ('url' in src) {
    if (src.url === null || src.url === '') out.url = null;
    else if (typeof src.url !== 'string' || !isHttpUrl(src.url.trim())) {
      errs.push('url 必须是 http(s) 链接');
    } else out.url = src.url.trim().slice(0, 1000);
  } else if (!opts.partial) {
    errs.push('外链登记需要 url');
  }

  for (const [key, max] of [
    ['product', 64],
    ['color', 32],
    ['scene', 64],
  ] as const) {
    if (key in src) {
      const v = src[key];
      if (v === null || v === '') out[key] = null;
      else if (typeof v !== 'string') errs.push(`${key} 必须是字符串`);
      else out[key] = v.trim().slice(0, max) || null;
    }
  }

  if ('platform' in src) {
    const v = src.platform;
    if (v === null || v === '') out.platform = null;
    else if (typeof v !== 'string' || !isPlatformKey(v)) errs.push('platform 不是已注册的平台键');
    else out.platform = v;
  }

  if ('tags' in src) {
    const v = src.tags;
    if (v === null) out.tags = [];
    else if (!Array.isArray(v)) errs.push('tags 必须是字符串数组');
    else {
      const tags: string[] = [];
      for (const it of v) {
        if (typeof it !== 'string') {
          errs.push('tags 必须全部是字符串');
          break;
        }
        const t = it.trim().replace(/^#/, '').slice(0, 30);
        if (t && !tags.includes(t)) tags.push(t);
      }
      if (tags.length > 30) errs.push('tags 最多 30 个');
      out.tags = tags;
    }
  }

  if ('note' in src) {
    if (src.note === null || src.note === '') out.note = null;
    else if (typeof src.note !== 'string') errs.push('note 必须是字符串');
    else out.note = src.note.trim().slice(0, 1000) || null;
  }

  if (errs.length) return { ok: false, message: errs.join('；') };
  return { ok: true, data: out };
}

/**
 * M3 · 智能分类（规则引擎版）
 *
 * 从文件名 + 标题推断 类型 / 产品 / 颜色 / 场景 / 平台 / 标签。
 * 规则来自路耐实际素材命名习惯（门店、门头、门店陈列、模特、试穿、九宫格…）。
 * 没接大模型：当前部署无模型密钥，规则打标可离线、稳定，
 * 结果只是「建议」—— 上传表单里预填，运营可改。
 */

export interface AssetSuggestion {
  kind?: AssetKind;
  product?: string | null;
  color?: string | null;
  scene?: string | null;
  platform?: string | null;
  tags: string[];
  /** 命中了哪些关键词 */
  hits: string[];
}

const PRODUCT_WORDS: [string, string[]][] = [
  // 打标结果是给人看的，所以产品名一律用「路耐」口径；
  // 旧系列名（星野/凌云/风行）只作为匹配关键词留着 —— 老素材文件名里可能还带着，
  // 命中后归到对应的路耐产品，不至于打错标。
  ['路耐 10000mm 防水冲锋衣', ['冲锋衣', '硬壳', '防水', '10000mm', 'jacket', '星野', 'xingye']],
  ['路耐 95g 白鸭绒鹅绒服', ['鹅绒', '羽绒', '白鸭绒', '95g', 'down', '凌云', 'lingyun']],
  ['路耐软壳外套', ['软壳', '防泼水', 'softshell', '风行', 'fengxing']],
  ['路耐少年校服套装', ['校服', '学生', '学校', '运动服']],
];

const COLOR_WORDS: [string, string[]][] = [
  ['雾灰', ['雾灰', '灰']],
  ['云白', ['云白', '白']],
  ['松绿', ['松绿', '绿']],
  ['岩黑', ['岩黑', '黑']],
];

const SCENE_WORDS: [string, string[]][] = [
  ['门店门头', ['门头', '招牌', '外墙', '店招']],
  ['门店环境', ['门店', '店内', '陈列', '货架', '收银台', '试衣间', '店铺']],
  ['模特上身', ['模特', '上身', '试穿', '穿搭', 'look', '棚拍']],
  ['产品细节', ['细节', '面料', '拉链', '吊牌', '特写', '微距']],
  ['户外场景', ['户外', '山', '徒步', '露营', '骑行', '实景']],
  ['活动物料', ['海报', '主图', 'banner', '封面', '九宫格', 'logo', '二维码']],
];

const PLATFORM_WORDS: [string, string[]][] = [
  ['douyin', ['抖音', '竖屏', '分镜', 'douyin', '视频']],
  ['xiaohongshu', ['小红书', '笔记', 'xhs', '九图']],
  ['shipinhao', ['视频号', 'shipinhao']],
  ['wechat_mp', ['公众号', '头图', '封面图', 'mp']],
  ['moments', ['朋友圈', '九宫格']],
  ['meituan', ['美团', '团购']],
  ['dianping', ['点评', '大众点评']],
];

export function suggestAssetMeta(filename: string, title?: string): AssetSuggestion {
  const text = `${filename || ''} ${title || ''}`.toLowerCase();
  const hits: string[] = [];

  let kind: AssetKind | undefined;
  const ext = (filename.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic'].includes(ext)) kind = 'image';
  else if (['mp4', 'mov', 'webm', 'm4v'].includes(ext)) kind = 'video';
  else if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt'].includes(ext)) kind = 'doc';

  let product: string | null = null;
  for (const [name, words] of PRODUCT_WORDS) {
    if (words.some((w) => text.includes(w))) {
      product = name;
      hits.push(`产品←${name}`);
      break;
    }
  }
  let color: string | null = null;
  for (const [name, words] of COLOR_WORDS) {
    if (words.some((w) => text.includes(w))) {
      color = name;
      hits.push(`颜色←${name}`);
      break;
    }
  }
  let scene: string | null = null;
  for (const [name, words] of SCENE_WORDS) {
    if (words.some((w) => text.includes(w))) {
      scene = name;
      hits.push(`场景←${name}`);
      break;
    }
  }
  let platform: string | null = null;
  for (const [key, words] of PLATFORM_WORDS) {
    if (words.some((w) => text.includes(w))) {
      platform = key;
      hits.push(`平台←${key}`);
      break;
    }
  }

  const tags: string[] = [];
  for (const extra of ['路耐', 'LUNAI', '门店', '产品图', '模特图', '素材']) {
    if (text.includes(extra.toLowerCase())) tags.push(extra);
  }
  if (product) tags.push(...product.split(/[ ｜]/).filter((s) => s.length >= 2).slice(0, 3));
  if (color) tags.push(color);
  if (scene) tags.push(scene);
  // 通用兜底标签
  if (kind === 'video') tags.push('视频素材');
  if (kind === 'image') tags.push('图片素材');

  return {
    kind,
    product,
    color,
    scene,
    platform,
    tags: Array.from(new Set(tags)).slice(0, 8),
    hits,
  };
}
