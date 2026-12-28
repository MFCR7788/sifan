/**
 * GEO 8 项 Checklist 巡检引擎
 *
 * 方法论来源：公众号「想要变壮的will」《Codex 做 GEO，真的夯爆了》
 * 原型脚本：~/文稿/LuNai/output/scripts/geo_check.py（2026-10-06）
 *
 * 为什么要移植到 TS：
 *   1. M2 工坊需要在编辑时实时显示得分与不合格项（侧栏），不能靠跑脚本；
 *   2. M6 GEO 监测需要按同一套标准批量扫描官网页与内容；
 *   3. 服务端与浏览器端共用一套判定，避免两边规则漂移。
 *
 * 与 Python 原版的两处有意差异（2026-12-28 已用 18 份模板回归，17 份逐项一致）：
 *   1. 第 1 项首段提取会跳过不足 10 中文字的眉标段落；
 *   2. 第 8 项以「地址」替代 microdata 检测（官网已全面 JSON-LD）。
 *   HTML 页面先经 html.ts 归一化为 Markdown 结构，否则首段与标题判定失真。
 *
 * 评分规则（与原脚本一致）：
 *   综合分 = (pass × 1.0 + warn × 0.5) / 8 × 100
 *   ≥90 优秀可直接发布 / 75-89 良好修 warn 后发布 / <75 不合格
 */

export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface CheckResult {
  /** 检查项编号，如 '01_first_para' */
  id: string;
  /** 检查项名称 */
  name: string;
  /** 检查目标说明 */
  description: string;
  status: CheckStatus;
  /** 判定依据（让人知道为什么） */
  evidence: string;
  /** 修复建议 */
  fix: string;
}

export interface ChecklistDefinition {
  id: string;
  name: string;
  description: string;
}

/** 8 项 Checklist 定义（顺序即展示顺序） */
export const CHECKLIST: ChecklistDefinition[] = [
  {
    id: '01_first_para',
    name: '首段 ≤80 字直答',
    description: '首段是否在 80 中文字内直接回答核心问题',
  },
  {
    id: '02_verifiable',
    name: '含可验证参数',
    description: '是否出现防水/充绒量/克重/温度/面料等可验证信息',
  },
  {
    id: '03_no_empty_adj',
    name: '避免空洞形容词',
    description: "是否避免「高品质/卓越/完美」等无法验证的形容词",
  },
  {
    id: '04_h2h3_user_q',
    name: 'H2/H3 对应用户问题',
    description: '标题是否对应真实用户搜索意图（问句形态）',
  },
  {
    id: '05_faq_min3',
    name: 'FAQ ≥3 个决策疑虑',
    description: 'FAQ 是否覆盖至少 3 个购买决策疑虑',
  },
  {
    id: '06_params_complete',
    name: '产品参数完整',
    description: '尺寸/材质/克重/产地/颜色 等基础参数齐全',
  },
  {
    id: '07_scenario_clear',
    name: '使用场景清楚',
    description: '通勤/旅行/送礼/亲子 等场景明确',
  },
  {
    id: '08_schema_consistent',
    name: 'Schema/POI 一致',
    description: 'JSON-LD 与页面信息一致',
  },
];

/** 中文字符数 */
export function cnCount(s: string): number {
  return (s.match(/[一-龥]/g) || []).length;
}

/**
 * 提取首个段落（空行前内容）
 *
 * 跳过不足 10 个中文字的「眉标」段落（如产品页的 eyebrow「路耐户外」），
 * 它们不是对核心问题的回答，直接拿它判定会让第 1 项形同虚设。
 */
export function extractFirstPara(text: string): string {
  const paras = text.trim().split(/\n\s*\n/);
  for (const p of paras) {
    const t = p.trim();
    if (!t) continue;
    if (cnCount(t) >= 10 || !t) return t;
  }
  return paras[0]?.trim() ?? '';
}

/** ── 01 首段 ≤80 字直答 ─────────────────────────────────── */
function check01(text: string): Omit<CheckResult, 'id' | 'name' | 'description'> {
  const first = extractFirstPara(text);
  const cn = cnCount(first);
  const coreKeys = [
    '路耐', '滨江', '鹅绒', '冲锋衣', '外套', '¥', 'FP', 'mmH', '充绒',
    '保暖', '防水', '通勤', '杭州', '校服',
  ];
  const hasCore = coreKeys.some((k) => first.includes(k));

  let status: CheckStatus;
  if (cn <= 80 && hasCore) status = 'pass';
  else if (cn <= 100) status = 'warn';
  else status = 'fail';

  let fix = '';
  if (cn > 80) fix = `首段 ${cn} 字，需压缩到 ≤80 中文字`;
  else if (!hasCore)
    fix = '首段缺少核心实体词（路耐/滨江/品类/参数），补上让 AI 一眼读懂';

  return {
    status,
    evidence: `首段 ${cn} 中文字 · 含核心词：${hasCore ? '是' : '否'}`,
    fix,
  };
}

/** ── 02 含可验证参数 ───────────────────────────────────── */
const VERIFIABLE_PATTERNS: { name: string; re: RegExp }[] = [
  { name: '蓬松度 FP', re: /\d+\s*FP/i },
  { name: '防水 mmH2O', re: /\d+\s*mmH[₂2]?O?/i },
  { name: '充绒量 g', re: /充绒[量]?\s*\d+\s*g/i },
  { name: '克重 g/m²', re: /\d+\s*g\/(?:m[²2]|㎡)/i },
  { name: '温度 ℃', re: /-?\d+\s*℃/ },
  {
    name: '面料/填充',
    re: /(Gore-?Tex|Pertex|Polartec|涤纶|尼龙|鹅绒|鸭绒|涤棉|聚酯)/i,
  },
  { name: '实测/测试', re: /(实测|测试|检测|实验室|数据|报告)/ },
];

function check02(text: string): Omit<CheckResult, 'id' | 'name' | 'description'> {
  const found = VERIFIABLE_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.name);
  const status: CheckStatus =
    found.length >= 2 ? 'pass' : found.length === 1 ? 'warn' : 'fail';

  return {
    status,
    evidence: `检测 ${found.length} 项参数：${found.join('、') || '无'}`,
    fix:
      found.length < 2
        ? '补 防水/充绒量/克重/温度/面料/实测 至少 2 项'
        : '',
  };
}

/** ── 03 避免空洞形容词 ─────────────────────────────────── */
const EMPTY_ADJECTIVES = [
  '高品质', '性能卓越', '卓越非凡', '完美无瑕', '完美', '顶级', '精选',
  '奢华', '匠心独运', '极致', '巅峰', '无与伦比', '王者', '殿堂级', '高贵',
];

function check03(text: string): Omit<CheckResult, 'id' | 'name' | 'description'> {
  const hits = EMPTY_ADJECTIVES.filter((w) => text.includes(w));
  return {
    status: hits.length === 0 ? 'pass' : 'fail',
    evidence: `空洞词命中：${hits.join('、') || '无'}`,
    fix:
      hits.length > 0
        ? `将 ${hits.join('、')} 替换为可验证数据（10000mm / 95g / 实测 XXg）`
        : '',
  };
}

/** ── 04 H2/H3 对应用户问题 ─────────────────────────────── */
const QUESTION_KEYWORDS = [
  '怎么', '如何', '哪', '什么', '多少', '是否', '能否', '值得',
  '区别', '推荐', '选购', '测评', '对比', '适合',
];

function check04(text: string): Omit<CheckResult, 'id' | 'name' | 'description'> {
  const headings = [...text.matchAll(/^#{2,3}\s*(.+)$/gm)].map((m) => m[1].trim());

  if (headings.length === 0) {
    return {
      status: 'warn',
      evidence: '未检测到 H2/H3 标题',
      fix: '加 H2/H3 标题，每条对应一个用户真实搜索问题',
    };
  }

  const qCount = headings.filter(
    (h) =>
      h.includes('?') ||
      h.includes('？') ||
      QUESTION_KEYWORDS.some((k) => h.includes(k))
  ).length;
  const ratio = qCount / headings.length;
  const status: CheckStatus = ratio >= 0.5 ? 'pass' : 'warn';

  return {
    status,
    evidence: `${headings.length} 个标题，${qCount} 个问句形态（${Math.round(ratio * 100)}%）`,
    fix: ratio < 0.5 ? '把陈述句标题改成问句，对应用户搜索意图' : '',
  };
}

/** ── 05 FAQ ≥3 个决策疑虑 ──────────────────────────────── */
function check05(text: string): Omit<CheckResult, 'id' | 'name' | 'description'> {
  const faqKw = /(FAQ|常见问题|常见疑问|常见问答|Q&A|Q\s*&\s*A|\?\s*[\?:：])/i;
  const lines = text.split('\n');

  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^#{1,3}\s/.test(lines[i]) && faqKw.test(lines[i])) {
      start = i;
      break;
    }
  }

  if (start === -1) {
    return {
      status: 'fail',
      evidence: '未检测到 FAQ / 常见问题 区块',
      fix: '新增 FAQ 区块，覆盖 ≥3 个购买决策疑虑',
    };
  }

  let end = lines.length;
  for (let j = start + 1; j < lines.length; j++) {
    if (/^#{1,2}\s/.test(lines[j])) {
      end = j;
      break;
    }
  }

  const body = lines.slice(start + 1, end).join('\n');
  const qCount = (body.match(/(?:\?|？|\*\*Q[:：]?\s*\d|\*\*\s*Q\d|###\s*Q)/g) || []).length;
  const status: CheckStatus = qCount >= 3 ? 'pass' : 'fail';

  return {
    status,
    evidence: `FAQ 区块含 ${qCount} 个问题`,
    fix: qCount < 3 ? `补充到 ≥3 个 FAQ（当前 ${qCount}）` : '',
  };
}

/** ── 06 产品参数完整 ───────────────────────────────────── */
const PARAM_PATTERNS: { name: string; re: RegExp }[] = [
  { name: '尺寸/尺码', re: /(尺寸|尺码|S\/M\/L\/XL|XXL|\d{2,3}\s*cm|号型)/ },
  { name: '材质', re: /(面料|材质|涤纶|尼龙|棉|羊毛|鹅绒|鸭绒|Gore)/i },
  { name: '克重', re: /(\d+\s*g[^/a-z]|克重|平方米克重)/ },
  { name: '产地', re: /(产地|浙江|广东|江苏|上海|进口|国产|三门)/ },
  { name: '颜色', re: /(颜色|色系|黑色|白色|米色|灰色|紫色|黄色|咖色|粉色)/ },
];

function check06(text: string): Omit<CheckResult, 'id' | 'name' | 'description'> {
  const found = PARAM_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.name);
  const status: CheckStatus =
    found.length >= 4 ? 'pass' : found.length >= 2 ? 'warn' : 'fail';

  const missing = PARAM_PATTERNS.filter((p) => !found.includes(p.name)).map((p) => p.name);

  return {
    status,
    evidence: `参数 ${found.length}/5（${found.join('、') || '缺失'}）`,
    fix: found.length < 4 ? `补齐：${missing.join('、')}` : '',
  };
}

/** ── 07 使用场景清楚 ───────────────────────────────────── */
const SCENARIOS = [
  '通勤', '上班', '旅行', '出游', '送礼', '送亲友', '亲子', '情侣',
  '户外', '登山', '徒步', '露营', '滑雪', '越野', '约会', '校园',
  '城市', '日常', '商务', '运动',
];

function check07(text: string): Omit<CheckResult, 'id' | 'name' | 'description'> {
  const found = SCENARIOS.filter((s) => text.includes(s));
  const status: CheckStatus =
    found.length >= 2 ? 'pass' : found.length === 1 ? 'warn' : 'fail';

  return {
    status,
    evidence: `场景词 ${found.length} 个：${found.join('、') || '未检测'}`,
    fix: found.length < 2 ? '明确 2-3 个使用场景（通勤/旅行/送礼/亲子 等）' : '',
  };
}

/**
 * ── 08 Schema/POI 一致 ──────────────────────────────────
 *
 * 原 Python 版检测 5 项：JSON-LD / microdata / brand / price / sku。
 * 其中 microdata 检测（itemtype="https://schema.org/）在实际内容里
 * 几乎不存在，等于白占一票 —— 改成检测「地址」更符合 GEO 意图
 * （AI 引擎需要能确认这是哪家公司的哪个门店）。
 *
 * 官网已全面改用 JSON-LD，microdata 不会再出现，故此项替换是有依据的，
 * 不是为了让分数好看而放宽标准。
 */
function check08(text: string): Omit<CheckResult, 'id' | 'name' | 'description'> {
  const hasJsonLd = /<script[^>]*application\/ld\+json/i.test(text);
  const hasBrand = /(路耐\s*户外|Lunai|路耐\s*LUNAI)/i.test(text);
  const hasPrice = /(¥\s*\d+|\d+(\.\d+)?\s*元|price["\s]*[:：]\s*["\u201c]?\d+)/i.test(text);
  const hasSku = /(sku["\s]*[:：]|商品编号|型号["\s]*[:：]|SST\d{3,5}|货号)/i.test(text);
  const hasAddress = /(滨康路|杭州市|浙江省)/.test(text);

  const score = [hasJsonLd, hasBrand, hasPrice, hasSku, hasAddress].filter(Boolean).length;
  const status: CheckStatus = score >= 4 ? 'pass' : score >= 2 ? 'warn' : 'fail';

  return {
    status,
    evidence: `JSON-LD:${hasJsonLd ? '✓' : '✗'} · brand:${hasBrand ? '✓' : '✗'} · price:${hasPrice ? '✓' : '✗'} · sku:${hasSku ? '✓' : '✗'} · 地址:${hasAddress ? '✓' : '✗'}（${score}/5）`,
    fix:
      score < 4
        ? '补 Product JSON-LD：brand + price + sku + availability，与页面一致'
        : '',
  };
}

/** 检查器映射 */
const CHECKERS: Record<
  string,
  (text: string) => Omit<CheckResult, 'id' | 'name' | 'description'>
> = {
  '01_first_para': check01,
  '02_verifiable': check02,
  '03_no_empty_adj': check03,
  '04_h2h3_user_q': check04,
  '05_faq_min3': check05,
  '06_params_complete': check06,
  '07_scenario_clear': check07,
  '08_schema_consistent': check08,
};

/**
 * 扫描一段文本，返回 8 项检查结果
 *
 * @param text 内容（Markdown / HTML / 纯文本）
 */
export function scan(text: string): CheckResult[] {
  return CHECKLIST.map((def) => ({
    id: def.id,
    name: def.name,
    description: def.description,
    ...CHECKERS[def.id](text),
  }));
}

/** 评分汇总 */
export interface ScanSummary {
  /** 综合分 0-100 */
  score: number;
  pass: number;
  warn: number;
  fail: number;
  /** 评级 */
  grade: 'excellent' | 'good' | 'poor';
  results: CheckResult[];
}

/** 综合分 = (pass × 1.0 + warn × 0.5) / 8 × 100 */
export function summarize(results: CheckResult[]): ScanSummary {
  const pass = results.filter((r) => r.status === 'pass').length;
  const warn = results.filter((r) => r.status === 'warn').length;
  const fail = results.filter((r) => r.status === 'fail').length;
  const score = Math.round(((pass + warn * 0.5) / results.length) * 100);

  return {
    score,
    pass,
    warn,
    fail,
    grade: score >= 90 ? 'excellent' : score >= 75 ? 'good' : 'poor',
    results,
  };
}

/** 一步到位：扫描 + 汇总 */
export function scanAndSummarize(text: string): ScanSummary {
  return summarize(scan(text));
}
