/**
 * M2-2 · 平台适配引擎
 *
 * 把一份母版（标题 / 钩子 / 关键数据 / 场景 / FAQ / 正文 / 品牌锚点）
 * 按平台模板的上限改写成各平台可直接发布的「标题 + 正文 + 话题标签」：
 *
 *   1. 变量先替换（{{waterproof}} → 10000mm 静水压），保证事实一致
 *   2. 标题按 titleMax 截断（优先断在标点 / 空格）
 *   3. 正文：不超上限原样保留 Markdown；超了按段落贪心取，保留钩子与关键数据；
 *      短平台（≤200 字）去掉 Markdown 记号，只留可读段落
 *   4. 标签：从品牌锚点 / 场景 / 产品词派生，去重、截长度、按 hashtagMax 裁剪
 *   5. 每一条改动都写进 warnings —— 运营要知道系统动了哪里
 *
 * 平台上限来自 console_roles 同层的 platform_templates（权限管理页可改），
 * 缺省取 platforms.ts 的 spec。
 */

import { PLATFORMS, platformLabel } from './platforms';
import { composeMasterText } from './content-compose';
import { renderVars, renderMasterVars, missingVars } from './brand-vars';
import type { PlatformTemplateView } from './permissions';

export interface AdaptSource {
  title?: string | null;
  hook?: string | null;
  keyData?: { label: string; value: string }[] | null;
  scenarios?: string[] | null;
  faqs?: { q: string; a: string }[] | null;
  brandAnchors?: string[] | null;
  body?: string | null;
  productSku?: string | null;
}

export interface AdaptedOutput {
  platform: string;
  label: string;
  title: string;
  body: string;
  hashtags: string[];
  warnings: string[];
  stats: { titleLen: number; bodyLen: number; tagCount: number };
  limits: { titleMax: number; bodyMax: number; hashtagMax: number; imageSpec: string };
}

const BREAK_CHARS = '。！？；，、,.!?;:： ';

/** 只取 composeMasterText 认识的字段（title 不进正文，否则首段变标题） */
function toCompose(m: AdaptSource) {
  return {
    hook: m.hook ?? null,
    productSku: m.productSku ?? null,
    keyData: m.keyData ?? null,
    scenarios: m.scenarios ?? null,
    faqs: m.faqs ?? null,
    brandAnchors: m.brandAnchors ?? null,
    body: m.body ?? null,
  };
}

function cutAt(text: string, max: number): { text: string; dropped: number } {
  if (max <= 0 || text.length <= max) return { text, dropped: 0 };
  let cut = text.slice(0, max);
  // 往前找最近的断点（不超过 25% 回退）
  const min = Math.floor(max * 0.75);
  for (let i = max - 1; i >= min; i -= 1) {
    if (BREAK_CHARS.includes(text[i])) {
      cut = text.slice(0, i + 1);
      break;
    }
  }
  return { text: cut.replace(/[\s，、；：,;:]+$/, ''), dropped: text.length - cut.length };
}

function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/^[-*]\s+/gm, '· ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 极短平台（≤200 字）：只留钩子 + 关键数据要点，丢掉长篇 */
function buildShortBody(master: AdaptSource, bodyMax: number): string {
  const parts: string[] = [];
  const hook = (master.hook || '').trim();
  if (hook) parts.push(hook);
  const kd = (master.keyData ?? []).filter((x) => x && (x.label || x.value));
  for (const item of kd) {
    const line = `· ${item.label}：${item.value}`;
    const next = parts.join('\n') + (parts.length ? '\n' : '') + line;
    if (next.length <= bodyMax) parts.push(line);
    else break;
  }
  if (parts.length === 0) {
    const body = stripMarkdown(master.body || '');
    return cutAt(body, bodyMax).text;
  }
  return cutAt(parts.join('\n'), bodyMax).text;
}

/** 标签候选：品牌锚点 + 场景 + 爆款词，去 # 去空格，去重，截 12 字 */
function buildHashtags(master: AdaptSource, platform: string, maxCount: number): { tags: string[]; trimmed: boolean } {
  const raw: string[] = [];
  for (const a of master.brandAnchors ?? []) raw.push(String(a));
  for (const s of master.scenarios ?? []) raw.push(String(s));
  if (master.title) raw.push(String(master.title));
  const platformDefaults: Record<string, string[]> = {
    douyin: ['冲锋衣', '户外穿搭', '轻户外'],
    xiaohongshu: ['冲锋衣推荐', '通勤穿搭', '户外装备'],
    shipinhao: ['冲锋衣', '国货户外'],
    weibo: ['冲锋衣', '户外运动'],
    moments: [],
    wechat_mp: [],
    meituan: ['团购', '门店优惠'],
    dianping: ['探店', '团购'],
    poi: ['门店', '导航'],
  };
  raw.push(...(platformDefaults[platform] ?? []));

  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    // 一句长文案拆成 2-3 字词块过长 —— 只取前 12 字，去掉空白与标点
    const cleaned = item.replace(/[\s#·，。、；：,.!?！？;:]+/g, '').slice(0, 12);
    if (cleaned.length < 2) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  if (maxCount <= 0) return { tags: [], trimmed: out.length > 0 };
  const tags = out.slice(0, maxCount);
  return { tags, trimmed: out.length > maxCount };
}

export function adaptMaster(
  rawMaster: AdaptSource,
  platform: string,
  tpl: PlatformTemplateView,
  vars: Record<string, string>
): AdaptedOutput {
  const master = renderMasterVars(rawMaster as Record<string, unknown>, vars) as AdaptSource;
  const warnings: string[] = [];

  const platformSpec = PLATFORMS.find((p) => p.key === platform);
  const label = platformSpec?.label ?? platformLabel(platform) ?? platform;

  // 未替换的占位符提示
  const probeText = [master.title, master.hook, master.body, ...(master.scenarios ?? []), ...(master.faqs ?? []).map((f) => f.q + f.a)].join('\n');
  const miss = missingVars(probeText || '', vars);
  if (miss.length > 0) warnings.push(`变量库缺少：${miss.map((k) => `{{${k}}}`).join(' ')}，已保留原样`);

  // 标题
  const titleMax = tpl.titleMax > 0 ? tpl.titleMax : 30;
  const rawTitle = (master.title || '').trim() || '（未填标题）';
  const tCut = cutAt(rawTitle, titleMax);
  if (tCut.dropped > 0) warnings.push(`标题超出 ${titleMax} 字上限，已截掉 ${tCut.dropped} 字`);

  // 正文
  const bodyMax = tpl.bodyMax > 0 ? tpl.bodyMax : 0;
  let body = '';
  if (bodyMax === 0) {
    body = stripMarkdown(composeMasterText(toCompose(master)));
    warnings.push('该平台不限正文字数，按完整内容输出');
  } else if (bodyMax <= 260) {
    body = buildShortBody(master, bodyMax);
    warnings.push(`短文案平台（≤${bodyMax} 字）：只保留钩子与关键数据要点，FAQ 与长正文已省略`);
  } else {
    const full = composeMasterText(toCompose(master));
    if (full.length <= bodyMax) {
      body = full;
    } else {
      // 段落贪心：按空行分段取，尽量保留结构完整的小节
      const paras = full.split('\n\n');
      const kept: string[] = [];
      let used = 0;
      for (const p of paras) {
        if (used + p.length + 2 > bodyMax) break;
        kept.push(p);
        used += p.length + 2;
      }
      if (kept.length === 0) {
        const c = cutAt(stripMarkdown(full), bodyMax);
        body = c.text;
        warnings.push(`正文超出 ${bodyMax} 字上限，已截断（丢掉约 ${c.dropped} 字）`);
      } else {
        body = kept.join('\n\n');
        const dropped = full.length - body.length;
        warnings.push(`正文超出 ${bodyMax} 字上限，已保留前 ${kept.length} 个段落，裁掉约 ${dropped} 字`);
      }
    }
  }

  if (platformSpec?.spec.idealChars) {
    const [lo] = platformSpec.spec.idealChars;
    if (body.length < lo) {
      warnings.push(`正文 ${body.length} 字，低于该平台推荐下限 ${lo} 字，建议补充场景或 FAQ`);
    }
  }

  // 标签
  const hashtagMax = tpl.hashtagMax;
  const { tags, trimmed } = buildHashtags(master, platform, hashtagMax);
  if (hashtagMax <= 0) {
    warnings.push('该平台不支持话题标签，已省略');
  } else if (trimmed) {
    warnings.push(`标签超出上限 ${hashtagMax} 个，已裁剪`);
  }

  return {
    platform,
    label,
    title: tCut.text,
    body,
    hashtags: tags,
    warnings,
    stats: { titleLen: tCut.text.length, bodyLen: body.length, tagCount: tags.length },
    limits: { titleMax, bodyMax, hashtagMax, imageSpec: tpl.imageSpec },
  };
}

/** 批量：按平台列表适配（缺模板的用 platforms.ts 默认值兜底） */
export function adaptForPlatforms(
  master: AdaptSource,
  platforms: string[],
  templates: PlatformTemplateView[],
  vars: Record<string, string>
): AdaptedOutput[] {
  return platforms.map((p) => {
    const tpl =
      templates.find((t) => t.platform === p) ??
      ({
        platform: p,
        label: platformLabel(p),
        titleMax: 30,
        bodyMax: PLATFORMS.find((x) => x.key === p)?.spec.maxChars ?? 500,
        hashtagMax: PLATFORMS.find((x) => x.key === p)?.spec.maxHashtags ?? 5,
        imageSpec: '',
        notes: '',
        customized: false,
      } as PlatformTemplateView);
    return adaptMaster(master, p, tpl, vars);
  });
}

export { renderVars };
