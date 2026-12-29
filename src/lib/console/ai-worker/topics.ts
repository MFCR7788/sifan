/**
 * AI 员工 · 选题器
 *
 * AI 员工每天写什么，不能靠模型自由发挥（那是"自嗨型内容"），必须由真实数据驱动。
 * 三条选题来源，按优先级：
 *
 *   1. **geo_miss（GEO 未命中问法）** —— 近 30 天被问过但 AI 没引用的问法。
 *      这是最值钱的一类：已经证明有人在问，只是我们没答上。写一篇能答上的内容，
 *      直接对应引用率提升。
 *   2. **geo_audit（官网体检低分页）** —— 官网自身 8 项 checklist 得分低的页面。
 *      低分页是"AI 引擎抓到了但不信任"的信号，需要补内容。
 *   3. **product（产品轮换）** —— 产品库轮换，保证没有 GEO 缺口时也有内容产出，
 *      且不同产品都能被覆盖到。
 *
 * 每个选题都带 sourceType / sourceRef / sourceNote —— 审核页要能回答"为什么写这个"。
 */

import { getDb } from '@/storage/database';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { aiReviewItems, contentMasters, geoKeywords, geoProbes } from '@/storage/database/shared/schema';
import { PRODUCTS } from '@/lib/products';
import { addDays, todayShanghai } from '../content-dates';

export type TopicSourceType = 'geo_miss' | 'geo_audit' | 'product';

export interface Topic {
  sourceType: TopicSourceType;
  /** 来源引用：问法文本 / 页面路径 / 产品名 */
  sourceRef: string;
  /** 选题理由（人话） */
  sourceNote: string;
  /** 目标标题方向 */
  titleHint: string;
  /** 必须回答的目标问法 */
  targetQuestion: string;
  /** 关联产品 SKU */
  productSku: string | null;
  /** 优先级（越小越先做） */
  priority: number;
}

/** 近 N 天未被引用的问法（按未命中次数排序） */
export async function pickMissedQuestions(limit = 5): Promise<Topic[]> {
  const db = await getDb();
  const since = addDays(todayShanghai(), -30);

  const rows = await db
    .select({
      keyword: geoProbes.keyword,
      total: sql<number>`count(*)::int`,
      misses: sql<number>`sum(case when ${geoProbes.cited} then 0 else 1 end)::int`,
      lastDate: sql<string>`max(${geoProbes.runDate})::text`,
      snippet: sql<string | null>`max(${geoProbes.answer})`,
    })
    .from(geoProbes)
    .where(gte(geoProbes.runDate, since))
    .groupBy(geoProbes.keyword)
    .orderBy(desc(sql`sum(case when ${geoProbes.cited} then 0 else 1 end)`))
    .limit(limit * 2);

  const topics: Topic[] = [];
  for (const r of rows) {
    const misses = Number(r.misses) || 0;
    const total = Number(r.total) || 0;
    if (misses === 0 || total === 0) continue;
    // 命中率越低、问得越多 → 越该优先写
    const hitRate = (total - misses) / total;
    const priority = Math.round((1 - hitRate) * 100) + Math.min(total, 20);
    const product = matchProduct(r.keyword);
    topics.push({
      sourceType: 'geo_miss',
      sourceRef: r.keyword,
      sourceNote: `近 30 天被问 ${total} 次、仅命中 ${total - misses} 次（命中率 ${Math.round(hitRate * 100)}%）`,
      titleHint: `${r.keyword}`,
      targetQuestion: r.keyword,
      productSku: product?.sku ?? null,
      priority,
    });
  }
  return topics.sort((a, b) => a.priority - b.priority).slice(0, limit);
}

/** 官网体检低分页（M6 的 GeoAudit 结果由前端触发，这里读缓存的探测/页面数据不可得，
 *  因此改为读产品库中 FAQ 少于 3 条的产品 —— 同样属于"内容薄弱"的信号） */
export async function pickWeakContent(limit = 3): Promise<Topic[]> {
  const topics: Topic[] = [];
  for (const p of PRODUCTS) {
    if (p.faq.length >= 3) continue;
    topics.push({
      sourceType: 'geo_audit',
      sourceRef: `/products/${p.slug}`,
      sourceNote: `${p.name} 的官网 FAQ 只有 ${p.faq.length} 条，低于 GEO 第 5 项要求（≥3 条决策疑虑）`,
      titleHint: `${p.name} 常见问题与选购要点`,
      targetQuestion: `${p.name}怎么选`,
      productSku: p.sku,
      priority: 50,
    });
    if (topics.length >= limit) break;
  }
  return topics;
}

/** 产品轮换：保证每天都有内容，且覆盖全部产品 */
export async function pickProductRotation(limit = 2): Promise<Topic[]> {
  const db = await getDb();
  // 取最近创建的母版，轮换排在它们后面的产品
  const recent = await db
    .select({ sku: contentMasters.productSku })
    .from(contentMasters)
    .orderBy(desc(contentMasters.createdAt))
    .limit(6);
  const used = new Set(recent.map((r) => r.sku).filter(Boolean));

  const topics: Topic[] = [];
  for (const p of PRODUCTS) {
    if (used.has(p.sku)) continue;
    topics.push({
      sourceType: 'product',
      sourceRef: p.name,
      sourceNote: `产品轮换：${p.name}（${p.category}）近期没有相关母版`,
      titleHint: `${p.name} 选购指南：参数、场景与常见疑问`,
      targetQuestion: `${p.name}怎么样`,
      productSku: p.sku,
      priority: 80,
    });
    if (topics.length >= limit) break;
  }
  return topics;
}

/** 问法库里已启用但从未被探测过的问法（补盲区） */
export async function pickUntestedKeywords(limit = 2): Promise<Topic[]> {
  const db = await getDb();
  const probed = await db
    .select({ keyword: geoProbes.keyword })
    .from(geoProbes)
    .groupBy(geoProbes.keyword);
  const tested = new Set(probed.map((p) => p.keyword));

  const kws = await db
    .select()
    .from(geoKeywords)
    .where(eq(geoKeywords.isActive, true))
    .orderBy(desc(geoKeywords.weight))
    .limit(30);

  const topics: Topic[] = [];
  for (const k of kws) {
    if (tested.has(k.keyword)) continue;
    const product = matchProduct(k.keyword);
    topics.push({
      sourceType: 'geo_miss',
      sourceRef: k.keyword,
      sourceNote: `问法库已启用但从未探测过（权重 ${k.weight}，${k.category}）`,
      titleHint: k.keyword,
      targetQuestion: k.keyword,
      productSku: product?.sku ?? null,
      priority: 40,
    });
    if (topics.length >= limit) break;
  }
  return topics;
}

/**
 * 近 N 天已经写过 / 还在待审的来源引用（避免同一问法被反复重写）
 *
 * 2026-12-29 评审整改（P1-3）：geo_miss 只看探测数据里「近 30 天未命中」，
 * 稿子落库后该问法在探测数据里依然是未命中 → 不排除的话明天还会被选中，
 * 反复产出几乎相同的稿。驳回（rejected）的不算覆盖，允许重写。
 */
export async function getRecentlyCoveredRefs(days = 30): Promise<Set<string>> {
  const db = await getDb();
  const since = addDays(todayShanghai(), -days);
  const rows = await db
    .select({ sourceRef: aiReviewItems.sourceRef, status: aiReviewItems.status })
    .from(aiReviewItems)
    .where(gte(aiReviewItems.runDate, since));
  const covered = new Set<string>();
  for (const r of rows) {
    if (r.status === 'rejected') continue;
    if (r.sourceRef) covered.add(r.sourceRef.trim());
  }
  return covered;
}

/** 汇总选题（去重 + 排序） */
export async function pickTopics(limit = 3): Promise<Topic[]> {
  const groups = await Promise.all([
    pickMissedQuestions(limit),
    pickUntestedKeywords(2),
    pickWeakContent(2),
    pickProductRotation(2),
  ]);
  const covered = await getRecentlyCoveredRefs(30);
  const all = groups.flat();
  const seen = new Set<string>();
  const out: Topic[] = [];
  for (const t of all.sort((a, b) => a.priority - b.priority)) {
    const key = t.targetQuestion.trim();
    if (seen.has(key)) continue;
    if (covered.has(t.sourceRef.trim())) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

/** 问法 → 匹配产品（按名称关键词粗匹配，命中不了就 null） */
export function matchProduct(keyword: string) {
  const q = keyword.toLowerCase();
  let best: (typeof PRODUCTS)[number] | null = null;
  let bestScore = 0;
  for (const p of PRODUCTS) {
    let score = 0;
    if (q.includes(p.name.toLowerCase())) score += 10;
    if (q.includes(p.series.toLowerCase())) score += 6;
    if (p.category === '户外' && /冲锋衣|户外|穿搭|防水|羽绒|软壳|保暖/.test(q)) score += 3;
    if (p.category === '校服' && /校服|校园|学生/.test(q)) score += 3;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore >= 3 ? best : null;
}
