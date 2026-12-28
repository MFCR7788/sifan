/**
 * M6 GEO 监测 · 数据访问层
 *
 * 表：geo_keywords（问法库）× geo_probes（探测结果：一次 run × 问法 × 平台 = 一行）
 * 统计全部现算：引用率矩阵（最近一次 run）/ 趋势（按 run 聚合）/ 未命中问法（近 30 天）/
 * 同名干扰（confused=true）/ 实时探针（不落库）/ 自动探测（需模型密钥）。
 */

import { getDb } from 'coze-coding-dev-sdk';
import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import {
  geoKeywords,
  geoProbes,
  type GeoKeyword,
  type GeoProbe,
} from '@/storage/database/shared/schema';
import { addDays, isDateStr, todayShanghai } from './content-dates';
import {
  ALERT_FLOOR,
  GEO_CATEGORIES,
  GEO_PLATFORMS,
  citationRate,
  geoPlatformLabel,
  judgeAnswer,
  type AnswerJudgement,
} from './geo';
import { askProbeModel, geoProviderStatus, type GeoProviderStatus } from './geo-llm';

export { geoProviderStatus };

// ── 关键词库 ───────────────────────────────────────────────

export interface KeywordInput {
  keyword?: string;
  category?: string;
  weight?: number;
  isActive?: boolean;
}

export function validateKeywordInput(input: KeywordInput, partial = false) {
  const out: { keyword?: string; category?: string; weight?: number; isActive?: boolean } = {};
  if (!partial || input.keyword !== undefined) {
    const k = String(input.keyword ?? '').trim();
    if (k.length < 2 || k.length > 200) return { ok: false as const, message: '问法需为 2-200 字' };
    out.keyword = k;
  }
  if (!partial || input.category !== undefined) {
    const c = String(input.category ?? '品类词').trim();
    out.category = (GEO_CATEGORIES as readonly string[]).includes(c) ? c : '品类词';
  }
  if (!partial || input.weight !== undefined) {
    const w = Number(input.weight ?? 1);
    if (!Number.isFinite(w) || w < 1 || w > 5) return { ok: false as const, message: '权重须为 1-5 的整数' };
    out.weight = Math.floor(w);
  }
  if (input.isActive !== undefined) out.isActive = !!input.isActive;
  return { ok: true as const, data: out };
}

export async function listKeywords(): Promise<GeoKeyword[]> {
  const db = await getDb();
  return db.select().from(geoKeywords).orderBy(asc(geoKeywords.category), asc(geoKeywords.createdAt));
}

export async function createKeyword(input: KeywordInput, userId: string | null) {
  const v = validateKeywordInput(input);
  if (!v.ok) return { ok: false as const, status: 400, message: v.message };
  const db = await getDb();
  const [dup] = await db
    .select({ id: geoKeywords.id })
    .from(geoKeywords)
    .where(eq(geoKeywords.keyword, v.data.keyword!))
    .limit(1);
  if (dup) return { ok: false as const, status: 409, message: '该问法已存在' };
  const [row] = await db
    .insert(geoKeywords)
    .values({
      keyword: v.data.keyword!,
      category: v.data.category!,
      weight: v.data.weight!,
      isActive: v.data.isActive ?? true,
      createdBy: userId,
    })
    .returning();
  return { ok: true as const, keyword: row };
}

export async function updateKeyword(id: string, input: KeywordInput) {
  const v = validateKeywordInput(input, true);
  if (!v.ok) return { ok: false as const, status: 400, message: v.message };
  const db = await getDb();
  const [before] = await db.select().from(geoKeywords).where(eq(geoKeywords.id, id)).limit(1);
  if (!before) return { ok: false as const, status: 404, message: '问法不存在' };
  if (v.data.keyword && v.data.keyword !== before.keyword) {
    const [dup] = await db
      .select({ id: geoKeywords.id })
      .from(geoKeywords)
      .where(eq(geoKeywords.keyword, v.data.keyword))
      .limit(1);
    if (dup) return { ok: false as const, status: 409, message: '该问法已存在' };
  }
  const [row] = await db
    .update(geoKeywords)
    .set({ ...v.data, updatedAt: new Date().toISOString() })
    .where(eq(geoKeywords.id, id))
    .returning();
  return { ok: true as const, keyword: row };
}

export async function deleteKeyword(id: string) {
  const db = await getDb();
  const [before] = await db.select().from(geoKeywords).where(eq(geoKeywords.id, id)).limit(1);
  if (!before) return { ok: false as const, status: 404, message: '问法不存在' };
  await db.delete(geoKeywords).where(eq(geoKeywords.id, id));
  return { ok: true as const };
}

// ── 探测记录 ───────────────────────────────────────────────

export interface ProbeView {
  id: string;
  runId: string;
  runDate: string;
  keyword: string;
  platform: string;
  platformLabel: string;
  model: string | null;
  cited: boolean;
  confused: boolean;
  competitors: string[];
  snippet: string;
  answer: string | null;
  latencyMs: number | null;
  createdAt: string;
}

function toView(p: GeoProbe): ProbeView {
  const j = judgeAnswer(p.answer);
  return {
    id: p.id,
    runId: p.runId,
    runDate: p.runDate,
    keyword: p.keyword,
    platform: p.platform,
    platformLabel: geoPlatformLabel(p.platform),
    model: p.model,
    cited: p.cited,
    confused: p.confused,
    competitors: Array.isArray(p.competitors) ? p.competitors : [],
    snippet: j.snippet,
    answer: p.answer,
    latencyMs: p.latencyMs,
    createdAt: p.createdAt,
  };
}

export async function listProbes(opts: { runDate?: string; limit?: number } = {}): Promise<ProbeView[]> {
  const db = await getDb();
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 300);
  const q = db.select().from(geoProbes);
  const rows = opts.runDate
    ? await q.where(eq(geoProbes.runDate, opts.runDate)).orderBy(desc(geoProbes.createdAt)).limit(limit)
    : await q.orderBy(desc(geoProbes.runDate), desc(geoProbes.createdAt)).limit(limit);
  return rows.map(toView);
}

/**
 * 手工录入一条平台回答：
 * 贴进某平台对某问法的真实回答 → 自动判定 cited/confused/竞品 → 落入当日手工 run
 */
export async function addManualProbe(input: {
  keyword: string;
  platform: string;
  answer: string;
  model?: string;
  runDate?: string;
}) {
  const keyword = String(input.keyword ?? '').trim();
  const platform = String(input.platform ?? '').trim();
  const answer = String(input.answer ?? '').trim();
  if (!keyword) return { ok: false as const, status: 400, message: '请选择或填写问法' };
  if (!platform || !GEO_PLATFORMS.some((p) => p.key === platform)) {
    return { ok: false as const, status: 400, message: '请选择平台' };
  }
  if (answer.length < 5) return { ok: false as const, status: 400, message: '请粘贴平台回答正文（至少 5 字）' };
  const runDate = input.runDate && isDateStr(input.runDate) ? input.runDate : todayShanghai();
  const j = judgeAnswer(answer);
  const db = await getDb();
  const [row] = await db
    .insert(geoProbes)
    .values({
      runId: `manual-${runDate}`,
      runDate,
      keyword,
      platform,
      model: input.model?.trim().slice(0, 64) || '手工录入',
      answer: answer.slice(0, 8000),
      cited: j.cited,
      confused: j.confused,
      competitors: j.competitors,
      latencyMs: null,
    })
    .returning();
  return { ok: true as const, probe: toView(row), judgement: j };
}

/** 自动探测：对启用问法 × 选定平台逐个问模型，判定后写库（需模型密钥） */
export async function runAutoProbes(opts: {
  platforms?: string[];
  keywordIds?: string[];
  maxKeywords?: number;
} = {}) {
  const status = geoProviderStatus();
  if (!status.configured) {
    return {
      ok: false as const,
      status: 503,
      message:
        '未配置探测模型密钥（MINIMAX_API_KEY / DEEPSEEK_API_KEY），自动探测不可用。可改为手工录入各平台回答，或先在服务器 .env.production 配置密钥。',
    };
  }
  const db = await getDb();
  const plats = (opts.platforms ?? ['deepseek', 'doubao', 'kimi'])
    .map((p) => p.trim())
    .filter((p) => GEO_PLATFORMS.some((x) => x.key === p));
  if (plats.length === 0) return { ok: false as const, status: 400, message: '请至少选择一个探测平台' };

  let kws: GeoKeyword[];
  if (opts.keywordIds && opts.keywordIds.length > 0) {
    kws = (await listKeywords()).filter((k) => opts.keywordIds!.includes(k.id));
  } else {
    kws = (await listKeywords()).filter((k) => k.isActive);
  }
  // 权重高的优先，限制单次探测规模，避免一次请求过久
  const cap = Math.min(Math.max(opts.maxKeywords ?? 4, 1), 6);
  kws = kws.sort((a, b) => b.weight - a.weight).slice(0, cap);
  if (kws.length === 0) return { ok: false as const, status: 400, message: '没有可探测的启用问法，请先在关键词库添加' };

  const runDate = todayShanghai();
  const runId = `geo-${runDate.replace(/-/g, '')}-${Date.now().toString(36).slice(-4)}`.slice(0, 36);

  const jobs: { keyword: string; platform: string; modelHint: string }[] = [];
  for (const k of kws) {
    for (const p of plats) {
      jobs.push({
        keyword: k.keyword,
        platform: p,
        modelHint: GEO_PLATFORMS.find((x) => x.key === p)?.model ?? '',
      });
    }
  }

  const results: { keyword: string; platform: string; ok: boolean; cited?: boolean; error?: string }[] = [];
  let cursor = 0;
  const CONCURRENCY = 3;

  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      const res = await askProbeModel(job.keyword, { platform: job.platform });
      if (!res.ok) {
        results.push({ keyword: job.keyword, platform: job.platform, ok: false, error: res.error });
        continue;
      }
      const j = judgeAnswer(res.answer);
      await db.insert(geoProbes).values({
        runId,
        runDate,
        keyword: job.keyword,
        platform: job.platform,
        model: res.model || job.modelHint || null,
        answer: res.answer,
        cited: j.cited,
        confused: j.confused,
        competitors: j.competitors,
        latencyMs: res.latencyMs,
      });
      results.push({ keyword: job.keyword, platform: job.platform, ok: true, cited: j.cited });
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, () => worker()));

  const okCount = results.filter((r) => r.ok).length;
  if (okCount === 0) {
    return {
      ok: false as const,
      status: 502,
      message: `探测全部失败：${results[0]?.error ?? '模型不可用'}`,
    };
  }
  return {
    ok: true as const,
    runId,
    runDate,
    total: jobs.length,
    succeeded: okCount,
    failed: jobs.length - okCount,
    cited: results.filter((r) => r.ok && r.cited).length,
    errors: results.filter((r) => !r.ok).map((r) => `${r.platform}：${r.error}`).slice(0, 5),
  };
}

/** 实时探针：即时问一个问题，返回判定结果（不落库） */
export async function probeQuestion(question: string) {
  const res = await askProbeModel(question);
  if (!res.ok) return { ok: false as const, status: res.status, message: res.error };
  const j: AnswerJudgement = judgeAnswer(res.answer);
  return {
    ok: true as const,
    question: question.trim(),
    answer: res.answer,
    judgement: j,
    latencyMs: res.latencyMs,
    model: res.model,
    /** 实际应答模型提供方（minimax / deepseek） */
    platform: res.provider,
    fallback: res.fallback,
  };
}

// ── 统计总览 ───────────────────────────────────────────────

export interface RunStat {
  runId: string;
  runDate: string;
  total: number;
  cited: number;
  rate: number;
  confused: number;
  createdAt: string | null;
}

export interface MatrixRow {
  keyword: string;
  category: string;
  inLibrary: boolean;
  cells: Record<string, { cited: boolean; confused: boolean; competitors: string[] } | null>;
  citedCount: number;
  totalCells: number;
}

export interface GeoOverview {
  provider: GeoProviderStatus;
  platforms: { key: string; label: string }[];
  categories: readonly string[];
  keywords: GeoKeyword[];
  runs: RunStat[];
  latestRun: RunStat | null;
  prevRun: RunStat | null;
  matrix: MatrixRow[];
  trend: { runDate: string; rate: number; total: number; cited: number }[];
  unmatched: { keyword: string; misses: number; total: number; lastDate: string; snippet: string }[];
  confusion: { keyword: string; platform: string; platformLabel: string; runDate: string; label: string; snippet: string }[];
  recentProbes: ProbeView[];
}

export async function getGeoOverview(): Promise<GeoOverview> {
  const db = await getDb();
  const [kws, runRows, latestProbeRows, missRows, confuseRows] = await Promise.all([
    listKeywords(),
    db
      .select({
        runId: geoProbes.runId,
        runDate: geoProbes.runDate,
        total: sql<number>`count(*)::int`,
        cited: sql<number>`sum(case when ${geoProbes.cited} then 1 else 0 end)::int`,
        confused: sql<number>`sum(case when ${geoProbes.confused} then 1 else 0 end)::int`,
        createdAt: sql<string | null>`min(${geoProbes.createdAt})::text`,
      })
      .from(geoProbes)
      .groupBy(geoProbes.runId, geoProbes.runDate)
      .orderBy(desc(geoProbes.runDate), desc(sql`min(${geoProbes.createdAt})`))
      .limit(30),
    db.select().from(geoProbes).orderBy(desc(geoProbes.runDate), desc(geoProbes.createdAt)).limit(300),
    db
      .select({
        keyword: geoProbes.keyword,
        total: sql<number>`count(*)::int`,
        misses: sql<number>`sum(case when ${geoProbes.cited} then 0 else 1 end)::int`,
        lastDate: sql<string>`max(${geoProbes.runDate})::text`,
      })
      .from(geoProbes)
      .where(gte(geoProbes.runDate, addDays(todayShanghai(), -30)))
      .groupBy(geoProbes.keyword)
      .orderBy(desc(sql`sum(case when ${geoProbes.cited} then 0 else 1 end)`))
      .limit(20),
    db
      .select()
      .from(geoProbes)
      .where(eq(geoProbes.confused, true))
      .orderBy(desc(geoProbes.createdAt))
      .limit(30),
  ]);

  const runs: RunStat[] = runRows.map((r) => ({
    runId: r.runId,
    runDate: r.runDate,
    total: Number(r.total) || 0,
    cited: Number(r.cited) || 0,
    rate: citationRate(Number(r.cited) || 0, Number(r.total) || 0),
    confused: Number(r.confused) || 0,
    createdAt: r.createdAt ?? null,
  }));
  const latestRun = runs[0] ?? null;
  const prevRun = runs[1] ?? null;

  // 最近一次 run 的探测行 → 引用率矩阵
  const latestRows = latestRun ? latestProbeRows.filter((p) => p.runId === latestRun.runId) : [];
  const platformKeys = GEO_PLATFORMS.map((p) => p.key);
  const matrices = new Map<string, MatrixRow>();

  // 先按启用问法建行（即便最近一次没探测到也显示为「未探测」）
  const kwByText = new Map(kws.map((k) => [k.keyword, k]));
  for (const k of kws) {
    if (!k.isActive) continue;
    matrices.set(k.keyword, {
      keyword: k.keyword,
      category: k.category,
      inLibrary: true,
      cells: Object.fromEntries(platformKeys.map((p) => [p, null])),
      citedCount: 0,
      totalCells: 0,
    });
  }
  for (const p of latestRows) {
    let row = matrices.get(p.keyword);
    if (!row) {
      row = {
        keyword: p.keyword,
        category: kwByText.get(p.keyword)?.category ?? '品类词',
        inLibrary: kwByText.has(p.keyword),
        cells: Object.fromEntries(platformKeys.map((x) => [x, null])),
        citedCount: 0,
        totalCells: 0,
      };
      matrices.set(p.keyword, row);
    }
    if (!platformKeys.includes(p.platform)) platformKeys.push(p.platform);
    row.cells[p.platform] = {
      cited: p.cited,
      confused: p.confused,
      competitors: Array.isArray(p.competitors) ? p.competitors : [],
    };
    row.totalCells += 1;
    if (p.cited) row.citedCount += 1;
  }

  const matrix = Array.from(matrices.values()).sort((a, b) => {
    if (a.inLibrary !== b.inLibrary) return a.inLibrary ? -1 : 1;
    if (a.citedCount !== b.citedCount) return a.citedCount - b.citedCount;
    return a.keyword.localeCompare(b.keyword);
  });

  // 趋势：按日期聚合（同一天多个 run 合并）
  const byDate = new Map<string, { cited: number; total: number }>();
  for (const r of runs) {
    const cur = byDate.get(r.runDate) ?? { cited: 0, total: 0 };
    cur.cited += r.cited;
    cur.total += r.total;
    byDate.set(r.runDate, cur);
  }
  const trend = Array.from(byDate.entries())
    .map(([runDate, v]) => ({ runDate, rate: citationRate(v.cited, v.total), total: v.total, cited: v.cited }))
    .sort((a, b) => a.runDate.localeCompare(b.runDate))
    .slice(-14);

  // 未命中问法：近 30 天 cited=false 占比高的
  const missSnippet = new Map<string, string>();
  for (const p of latestProbeRows) {
    if (!p.cited && !missSnippet.has(p.keyword)) {
      const snip = (p.answer ?? '').replace(/\s+/g, ' ').trim().slice(0, 90);
      missSnippet.set(p.keyword, snip ? `${snip}${snip.length >= 90 ? '…' : ''}` : '');
    }
  }
  const unmatched = missRows
    .filter((r) => Number(r.misses) > 0)
    .map((r) => ({
      keyword: r.keyword,
      misses: Number(r.misses) || 0,
      total: Number(r.total) || 0,
      lastDate: r.lastDate ?? '',
      snippet: missSnippet.get(r.keyword) ?? '',
    }));

  const confusion = confuseRows.map((p) => ({
    keyword: p.keyword,
    platform: p.platform,
    platformLabel: geoPlatformLabel(p.platform),
    runDate: p.runDate,
    label: judgeAnswer(p.answer).homonym ?? '同名主体',
    snippet: (p.answer ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
  }));

  return {
    provider: geoProviderStatus(),
    platforms: GEO_PLATFORMS.map((p) => ({ key: p.key, label: p.label })),
    categories: GEO_CATEGORIES,
    keywords: kws,
    runs,
    latestRun,
    prevRun,
    matrix,
    trend,
    unmatched,
    confusion,
    recentProbes: latestRows.slice(0, 60).map(toView),
  };
}

// 供通知中心引用阈值（保持一处定义）
export const GEO_ALERT_FLOOR = ALERT_FLOOR;
