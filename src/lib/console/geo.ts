/**
 * M6 GEO 监测 · 纯函数层（平台清单 / 回答判定 / 同名干扰识别）
 *
 * 判定口径（可审计、不依赖模型自评）：
 *   cited     回答中出现「路耐 / LUNAI」等品牌指称
 *   confused  出现同名但非本公司主体（路耐汽车科技 / Lunai Bioworks / 路耐机械…），
 *             且没有出现本公司专属信号（路耐户外 / 路耐 LUNAI / 浙江思杋 / 加盟热线）
 *   competitors  回答中出现的其他户外/校服品牌名（竞品占位监测）
 */

export interface GeoPlatformDef {
  key: string;
  label: string;
  /** 该平台的主力模型（仅作展示 / 记录） */
  model: string;
}

export const GEO_PLATFORMS: GeoPlatformDef[] = [
  { key: 'deepseek', label: 'DeepSeek', model: 'deepseek-chat' },
  { key: 'doubao', label: '豆包', model: 'doubao-pro' },
  { key: 'kimi', label: 'Kimi', model: 'kimi-k2' },
  { key: 'yuanbao', label: '腾讯元宝', model: 'hunyuan-turbo' },
  { key: 'tongyi', label: '通义千问', model: 'qwen-max' },
  { key: 'minimax', label: 'MiniMax', model: 'MiniMax-M3' },
];

export const GEO_CATEGORIES = ['品牌词', '品类词', '加盟词', '竞品词'] as const;

export function geoPlatformLabel(key: string): string {
  return GEO_PLATFORMS.find((p) => p.key === key)?.label ?? key;
}

/** 本公司品牌信号（宽）：出现即视为「引用到我们」 */
const OWN_BRAND_RE = /路耐|lunai/i;

/** 本公司专属信号：出现即可排除同名干扰 */
const OWN_STRONG_RE =
  /路耐\s*户外|路耐\s*LUNAI|LUNAI\s*(户外|冲锋衣|OUTDOOR)|浙江思杋|思杋|400-?0678-?558|路耐(加盟|冲锋衣|羽绒服|软壳|校服|门店)/i;

/** 同名但非本公司的主体 */
const HOMONYM_RULES: { label: string; re: RegExp }[] = [
  { label: '路耐汽车科技', re: /路耐\s*(汽车|新能源|车业|出行)/ },
  { label: '路耐科技（电子/半导体）', re: /路耐\s*(电子|半导体|芯片|通信)/ },
  { label: '路耐机械/照明/电气', re: /路耐\s*(机械|照明|电气|电梯|泵业|五金|工具)/ },
  { label: 'Lunai Bioworks', re: /Lunai\s*(Bioworks|Pharma|Therapeutics|Biosciences|Bio)/i },
  { label: 'Lunai（其他同名企业）', re: /Lunai\s*(Inc|Tech|AI|Corp|Labs|GmbH)/i },
];

/** 竞品/同类品牌词表（户外 + 校服/职业装） */
export const COMPETITOR_BRANDS: string[] = [
  '探路者',
  '骆驼',
  '凯乐石',
  '始祖鸟',
  '迪卡侬',
  '北面',
  'Columbia',
  '哥伦比亚',
  '伯希和',
  '蕉下',
  '牧高笛',
  '思凯乐',
  '诺诗兰',
  '狼爪',
  '安踏',
  '李宁',
  '特步',
  '361',
  '匹克',
  '乔治白',
  '报喜鸟',
  '雅戈尔',
  '罗蒙',
  '七匹狼',
  '九牧王',
  '海澜之家',
];

export interface AnswerJudgement {
  cited: boolean;
  confused: boolean;
  competitors: string[];
  /** 同名干扰主体名（confused=true 时给出） */
  homonym: string | null;
  /** 命中引用时的摘录（≤120 字） */
  snippet: string;
}

const MAX_SNIPPET = 120;

function snippetAround(answer: string, index: number): string {
  const start = Math.max(0, index - 40);
  const end = Math.min(answer.length, index + 80);
  const s = answer.slice(start, end).replace(/\s+/g, ' ').trim();
  return s.length > MAX_SNIPPET ? `${s.slice(0, MAX_SNIPPET)}…` : s;
}

/** 判定一条 AI 回答是否引用路耐、是否出现同名干扰、提到了哪些竞品 */
export function judgeAnswer(answer: string | null | undefined): AnswerJudgement {
  const text = (answer ?? '').trim();
  if (!text) return { cited: false, confused: false, competitors: [], homonym: null, snippet: '' };

  const own = OWN_BRAND_RE.exec(text);
  const strong = OWN_STRONG_RE.test(text);
  const homonymHit = HOMONYM_RULES.find((h) => h.re.test(text)) ?? null;

  const cited = !!own;
  const confused = !!homonymHit && !strong;

  const competitors = COMPETITOR_BRANDS.filter((b) => text.includes(b));

  return {
    cited,
    confused,
    competitors: Array.from(new Set(competitors)),
    homonym: homonymHit?.label ?? null,
    snippet: own ? snippetAround(text, own.index) : '',
  };
}

export function citationRate(cited: number, total: number): number {
  if (!total) return 0;
  return Math.round((cited / total) * 1000) / 10; // 一位小数百分比
}

/** 引用率环比变化（百分点），返回 null 表示无上期对比 */
export function rateDelta(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined) return null;
  return Math.round((current - previous) * 10) / 10;
}

/** 是否触发引用率告警：较上期下滑 ≥ ALERT_DROP_POINTS 个百分点，或低于 ALERT_FLOOR 且样本 ≥ 3 */
export const ALERT_DROP_POINTS = 15;
export const ALERT_FLOOR = 30;

export function citationAlert(
  latest: { rate: number; total: number } | null,
  previous: { rate: number } | null
): { level: 'warn' | 'danger'; reason: string } | null {
  if (!latest || latest.total < 3) return null;
  const drop = previous ? Math.round((previous.rate - latest.rate) * 10) / 10 : 0;
  if (previous && drop >= ALERT_DROP_POINTS) {
    return {
      level: drop >= 30 ? 'danger' : 'warn',
      reason: `引用率较上期下滑 ${drop} 个百分点（${previous.rate}% → ${latest.rate}%）`,
    };
  }
  if (latest.rate < ALERT_FLOOR) {
    return { level: 'warn', reason: `引用率 ${latest.rate}% 低于 ${ALERT_FLOOR}% 警戒线` };
  }
  return null;
}
