/**
 * AI 员工 · 主循环
 *
 * 每天跑一次（服务器 crontab → GET /api/cron/ai-worker）：
 *
 *   选题（真实数据驱动）
 *     → 写稿（模型 + 事实卡约束）
 *     → 事实越界检查（数字白名单）
 *     → GEO 巡检（8 项 checklist，低于 75 分不提交）
 *     → 平台适配（复用 M2 适配引擎）
 *     → 排期（铺到本周剩余空位）
 *     → 落 ai_review_items（待审队列）★ 停在这里，不进正式内容库
 *     → 生成日报 ai_daily_reports + 站内通知
 *
 * 铁律（写在这里也写在审核页）：
 *   - AI **不发布**。所有产物停在待审队列，等 BOSS 点「通过」才由 applyApproved 落库。
 *   - AI **不改事实源**。事实只读（products.ts / facts.ts / brand_variables）。
 *   - AI **不删数据**。全部 INSERT，不 UPDATE / DELETE 既有内容。
 */

import { getDb } from '@/storage/database';
import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import {
  aiDailyReports,
  aiReviewItems,
  contentEntries,
  contentMasters,
  geoKeywords as geoKeywordsRow,
  geoProbes,
  type AiReviewEntry,
  type AiReviewMaster,
  type AiReviewPayload,
} from '@/storage/database/shared/schema';
import { adaptForPlatforms } from '../adapt';
import { brandVarsMap } from '../brand-vars';
import { getPlatformTemplates } from '../permissions';
import { composeMasterText } from '../content-compose';
import { scanAndSummarize } from '@/lib/geo/checklist';
import { addDays, todayShanghai, weekStartOf, dayStart } from '../content-dates';
import { buildFactCard, findFactIssues, findLegacyNameIssues, LEGACY_SERIES_NAMES, productNameList } from './facts';
import { pickTopics, type Topic } from './topics';
import { writeMaster } from './writer';
import { scanForbiddenWords } from '@/lib/forbidden-words';

/** 一天最多产出几篇（避免刷屏，审核人一天能处理 3-5 条） */
const DAILY_MASTER_LIMIT = 3;
/** GEO 巡检低于此分不提交待审（写得太差不如不写） */
const GEO_SCORE_FLOOR = 75;
/** 单篇最多铺几个平台 */
const MAX_PLATFORMS_PER_MASTER = 3;
/** 每周排期每天最多几条（避免单平台刷屏） */
const MAX_PER_PLATFORM_PER_DAY = 1;

export interface AiRunOptions {
  /** 覆盖产出条数（测试用） */
  limit?: number;
  /** 只跑不落库（演练） */
  dryRun?: boolean;
  /** 指定日期（默认今天） */
  date?: string;
}

export interface AiRunResult {
  ok: boolean;
  date: string;
  /** 本次提交到待审队列的条数 */
  submitted: number;
  /** 各阶段明细 */
  details: {
    topic: string;
    sourceType: string;
    title: string;
    geoScore: number | null;
    factIssues: string[];
    platforms: string[];
    ok: boolean;
    error?: string;
  }[];
  /** 日报摘要 */
  summary: string;
  metrics: Record<string, number>;
  /** 是否已推站内通知 */
  notified: boolean;
  error?: string;
}

/** 依据选题内容挑平台（品类词偏图文、加盟词偏长文、品牌词偏短视频） */
function choosePlatforms(topic: Topic, keywords: { keyword: string; category: string }[]): string[] {
  const cat = keywords.find((k) => k.keyword === topic.targetQuestion)?.category ?? '';
  if (cat === '加盟词') return ['wechat_mp', 'weibo', 'moments'];
  if (cat === '竞品词') return ['xiaohongshu', 'weibo', 'douyin'];
  if (cat === '品牌词') return ['douyin', 'xiaohongshu', 'shipinhao'];
  return ['xiaohongshu', 'douyin', 'moments'];
}

/** 本周剩余可用空位（同平台当天已排则跳过） */
/**
 * 为本次运行的各平台各取一个空位。
 *
 * @param platforms 目标平台列表
 * @param weekStart 本周周一（YYYY-MM-DD）
 * @param reserved 本次运行内已被前面选题占用的槽位（key = 日期|平台）——
 *        必须跨选题共享，否则同一轮里 3 条稿子会全部抢到周一的同一个位置
 * @param todayStr 今天（北京时间），早于今天的日期不再排 —— 排到过去等于永远过期
 */
async function planSlots(
  platforms: string[],
  weekStart: string,
  reserved: Set<string> = new Set(),
  todayStr: string = todayShanghai()
) {
  const db = await getDb();
  const from = dayStart(weekStart).toISOString();
  const to = dayStart(addDays(weekStart, 7)).toISOString();
  const existing = await db
    .select({
      platform: contentEntries.platform,
      plannedAt: contentEntries.plannedAt,
      status: contentEntries.status,
    })
    .from(contentEntries)
    .where(
      and(
        gte(contentEntries.plannedAt, from),
        sql`${contentEntries.plannedAt} < ${to}`,
        sql`${contentEntries.status} <> 'cancelled'`
      )
    );

  // 已占用计数：key = 日期|平台（库里已有的 + 本次运行已占用的）
  const occupied = new Map<string, number>();
  for (const e of existing) {
    if (!e.plannedAt) continue;
    const d = new Date(new Date(e.plannedAt).getTime() + 8 * 3600_000).toISOString().slice(0, 10);
    const key = `${d}|${e.platform}`;
    occupied.set(key, (occupied.get(key) ?? 0) + 1);
  }
  for (const key of reserved) {
    occupied.set(key, (occupied.get(key) ?? 0) + 1);
  }

  // 时间点按平台习惯错开
  const timeByPlatform: Record<string, string[]> = {
    douyin: ['12:00', '19:30'],
    xiaohongshu: ['12:00', '20:30'],
    shipinhao: ['19:30'],
    weibo: ['09:00', '18:00'],
    moments: ['12:30'],
    wechat_mp: ['20:00'],
    meituan: ['10:00'],
    dianping: ['10:00'],
    poi: ['10:00'],
  };

  // 每个平台取本周最早的一个空位（每天每平台最多 MAX_PER_PLATFORM_PER_DAY 条）
  //
  // 2026-12-29 评审整改（P2-4）：原实现用 slots.filter(同平台).length >= 上限 判重，
  // 统计的是本次运行所有日期而不是当天 → 每个平台每次只排 1 条，第二时间点成了死代码；
  // 且槽位按下标分配，某平台拿不到槽位时会落到别的平台的时间槽上。
  const slots: { platform: string; plannedAt: string }[] = [];
  for (const p of platforms) {
    const times = timeByPlatform[p] ?? ['12:00'];
    for (let day = 0; day < 7; day += 1) {
      const date = addDays(weekStart, day);
      // 不排到已经过去的日期：过期的条目在发布闸门里会被判「已过时未发」
      if (date < todayStr) continue;
      const key = `${date}|${p}`;
      const used = occupied.get(key) ?? 0;
      if (used >= MAX_PER_PLATFORM_PER_DAY) continue;
      const t = times[Math.min(used, times.length - 1)];
      slots.push({ platform: p, plannedAt: new Date(`${date}T${t}:00+08:00`).toISOString() });
      occupied.set(key, used + 1);
      break;
    }
  }
  return slots;
}

/** 跑一轮 AI 员工 */
export async function runAiWorker(opts: AiRunOptions = {}): Promise<AiRunResult> {
  const date = opts.date || todayShanghai();
  const limit = Math.min(Math.max(opts.limit ?? DAILY_MASTER_LIMIT, 1), 6);
  const details: AiRunResult['details'] = [];
  let submitted = 0;

  try {
    const vars = await brandVarsMap();
    const factCard = buildFactCard(vars);
    const templates = await getPlatformTemplates();

    const db = await getDb();
    const keywords = await db
      .select({ keyword: geoKeywordsRow.keyword, category: geoKeywordsRow.category })
      .from(geoKeywordsRow)
      .where(eq(geoKeywordsRow.isActive, true));

    const topics = await pickTopics(limit);
    if (topics.length === 0) {
      const summary = '今日无选题：GEO 未命中问法、弱内容页与产品轮换都没有可写项（可能是数据还没跑起来）';
      await writeDailyReport(date, { summary, metrics: { topics: 0, submitted: 0 }, detail: { details: [] } });
      return { ok: true, date, submitted: 0, details, summary, metrics: { topics: 0, submitted: 0 }, notified: false };
    }

    const weekStart = weekStartOf(date);
    // 本次运行内已被占用的槽位（跨选题共享，保证同一天不重复排同一平台）
    const reserved = new Set<string>();

    for (const topic of topics) {
      const platforms = choosePlatforms(topic, keywords);
      const slots = await planSlots(platforms, weekStart, reserved, date);
      if (slots.length === 0) {
        details.push({
          topic: topic.targetQuestion,
          sourceType: topic.sourceType,
          title: topic.titleHint,
          geoScore: null,
          factIssues: [],
          platforms: [],
          ok: false,
          error: '本周排期已满，没有空位',
        });
        continue;
      }

      const written = await writeMaster({
        titleHint: topic.titleHint,
        targetQuestion: topic.targetQuestion,
        angle: topic.sourceNote,
        factCard,
        productSku: topic.productSku,
      });

      if (!written.ok || !written.master) {
        details.push({
          topic: topic.targetQuestion,
          sourceType: topic.sourceType,
          title: topic.titleHint,
          geoScore: null,
          factIssues: [],
          platforms: [],
          ok: false,
          error: written.error ?? '写稿失败',
        });
        continue;
      }

      const master: AiReviewMaster = written.master;

      // 事实越界检查
      const masterText = composeMasterText({
        hook: master.hook,
        productSku: master.productSku,
        keyData: master.keyData,
        scenarios: master.scenarios,
        faqs: master.faqs,
        brandAnchors: master.brandAnchors,
        body: master.body,
      });
      // 事实越界（数字）+ 命名不合规（旧系列名）—— 两类都必须在审核台标红
      const factIssues = [
        ...findFactIssues(masterText, vars),
        ...findLegacyNameIssues(masterText),
      ];

      // 旧系列名是品牌口径硬红线：产品对外一律称「路耐」。
      // 命中就不提交 —— 不是标红让人判断，是根本不让它进待审队列。
      // （写稿器内部已重试过一次；到这一步还留着旧名，说明模型改不掉。）
      const legacyIssues = findLegacyNameIssues(masterText);
      if (legacyIssues.length > 0) {
        details.push({
          topic: topic.targetQuestion,
          sourceType: topic.sourceType,
          title: master.title,
          geoScore: null,
          factIssues,
          platforms: [],
          ok: false,
          error: `产品名口径不合规（${legacyIssues.join('；')}）—— 不提交`,
        });
        continue;
      }

      // GEO 巡检
      const scan = scanAndSummarize(masterText);
      if (scan.score < GEO_SCORE_FLOOR) {
        details.push({
          topic: topic.targetQuestion,
          sourceType: topic.sourceType,
          title: master.title,
          geoScore: scan.score,
          factIssues,
          platforms: [],
          ok: false,
          error: `GEO 巡检 ${scan.score} 分，低于 ${GEO_SCORE_FLOOR} 分门槛，不提交`,
        });
        continue;
      }

      // 平台适配
      const adapted = adaptForPlatforms(master, platforms, templates, vars);
      const slotByPlatform = new Map(slots.map((s) => [s.platform, s]));
      // 占用标记：后续选题不再抢这些位置
      for (const sl of slots) {
        const d = new Date(new Date(sl.plannedAt).getTime() + 8 * 3600_000).toISOString().slice(0, 10);
        reserved.add(`${d}|${sl.platform}`);
      }
      const entries: AiReviewEntry[] = [];
      const skippedPlatforms: string[] = [];
      for (const a of adapted) {
        const slot = slotByPlatform.get(a.platform);
        if (!slot) {
          skippedPlatforms.push(a.label);
          continue;
        }
        // 平台违禁词检测（2026-12-29 P2-5）：命中只标红不阻断，由审核人决定
        const bad = scanForbiddenWords(
          `${a.title}\n${a.body}\n${(a.hashtags ?? []).join(' ')}`,
          a.platform
        );
        const warnings = [...a.warnings];
        if (bad.length > 0) warnings.push(`违禁词（${a.label}）：${bad.join('、')}`);
        entries.push({
          platform: a.platform,
          label: a.label,
          title: a.title,
          body: a.body,
          hashtags: a.hashtags,
          plannedAt: slot.plannedAt,
          warnings,
        });
      }

      if (entries.length === 0) {
        details.push({
          topic: topic.targetQuestion,
          sourceType: topic.sourceType,
          title: master.title,
          geoScore: scan.score,
          factIssues,
          platforms: [],
          ok: false,
          error: '本周排期已满，所选平台都没有空位',
        });
        continue;
      }

      const payload: AiReviewPayload = {
        master,
        entries,
        model: written.model,
        factCard: factCard.slice(0, 4000),
        warnings: [
          ...written.warnings,
          ...entries.flatMap((e) => e.warnings),
          ...(skippedPlatforms.length > 0 ? [`排期已满，未铺平台：${skippedPlatforms.join('、')}`] : []),
        ],
      };

      if (!opts.dryRun) {
        await db.insert(aiReviewItems).values({
          runDate: date,
          sourceType: topic.sourceType,
          sourceRef: topic.sourceRef,
          sourceNote: topic.sourceNote,
          title: master.title,
          payload,
          geoScore: scan.score,
          geoDetail: { results: scan.results, scannedAt: new Date().toISOString() },
          factIssues,
          status: 'pending',
        });
        submitted += 1;
      }

      details.push({
        topic: topic.targetQuestion,
        sourceType: topic.sourceType,
        title: master.title,
        geoScore: scan.score,
        factIssues,
        platforms: entries.map((e) => e.label),
        ok: true,
      });
    }

    const metrics = {
      topics: topics.length,
      submitted,
      rejected: details.filter((d) => !d.ok).length,
      factIssues: details.reduce((n, d) => n + d.factIssues.length, 0),
      geoAvg:
        details.filter((d) => d.geoScore !== null).length > 0
          ? Math.round(
              details.filter((d) => d.geoScore !== null).reduce((n, d) => n + (d.geoScore ?? 0), 0) /
                details.filter((d) => d.geoScore !== null).length
            )
          : 0,
    };

    const summary = buildSummary(date, metrics, details);
    let notified = false;
    if (!opts.dryRun) {
      await writeDailyReport(date, { summary, metrics, detail: { details } });
      notified = await notifyBoss(date, summary, submitted);
      if (notified) {
        // 2026-12-29（P2-6）：回写推送状态，避免该字段永远是 false
        await db
          .update(aiDailyReports)
          .set({ notified: true })
          .where(eq(aiDailyReports.reportDate, date));
      }
    }

    return { ok: true, date, submitted, details, summary, metrics, notified };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      date,
      submitted,
      details,
      summary: `AI 员工运行失败：${message}`,
      metrics: { topics: 0, submitted },
      notified: false,
      error: message,
    };
  }
}


function buildSummary(
  date: string,
  metrics: Record<string, number>,
  details: AiRunResult['details']
): string {
  const okList = details.filter((d) => d.ok);
  const badList = details.filter((d) => !d.ok);
  const parts = [
    `AI 员工 ${date}：选题 ${metrics.topics} 个，成稿提交 ${metrics.submitted} 条待审`,
    `GEO 巡检均分 ${metrics.geoAvg}`,
  ];
  if (metrics.factIssues > 0) parts.push(`事实越界/命名不合规 ${metrics.factIssues} 处需你确认`);
  if (badList.length) parts.push(`${badList.length} 条未提交（${badList[0].error ?? '质量不达标'}）`);
  if (okList.length) parts.push(`今日待审：${okList.map((d) => d.title).join('、')}`);
  return parts.join('；') + '。';
}

/** 写日报（幂等：同日覆盖） */
async function writeDailyReport(
  date: string,
  payload: { summary: string; metrics: Record<string, number>; detail: unknown }
): Promise<void> {
  const db = await getDb();
  await db
    .insert(aiDailyReports)
    .values({
      reportDate: date,
      summary: payload.summary,
      metrics: payload.metrics,
      detail: payload.detail,
      notified: false,
    })
    .onConflictDoUpdate({
      target: aiDailyReports.reportDate,
      set: {
        summary: payload.summary,
        metrics: payload.metrics,
        detail: payload.detail,
        notified: false,
        createdAt: new Date().toISOString(),
      },
    });
}

/** 推站内通知（复用 M9 通知中心；webhook 未配时只落站内） */
async function notifyBoss(date: string, summary: string, submitted: number): Promise<boolean> {
  try {
    const { createNotification } = await import('../notifications-repo');
    const res = await createNotification({
      kind: 'ai_daily',
      level: submitted > 0 ? 'info' : 'warn',
      title: `AI 员工日报 · ${date}`,
      body: summary,
      link: '/console/review',
      dedupeKey: `ai_daily:${date}`,
    });
    return !!res;
  } catch (err) {
    console.error('[ai-worker] 站内通知失败', err);
    return false;
  }
}

/**
 * 审核通过 → 落正式内容库（母版 + 平台条目 + 排期）
 *
 * 只有 BOSS 在审核台点「通过」才走这里。AI 自己绝不调用。
 *
 * 落库后平台条目的状态直接写 `pending_review`（待审），不是 `draft`（草稿）：
 *   - `draft` 不在 M4 发布闸门的 GATE_STATUSES 里，落下去等于躺在工坊里没人看得见；
 *   - `pending_review` 会立刻出现在 /console/publish 的闸门队列与「待审条目」计数里，
 *     运营在闸门上点一次「审核通过」即可进入发布队列，
 *     不必再回 M2 工坊手工点一次「提交待审」。
 * 换句话说：审核台这一关管「内容写得好不好」，发布闸门这一关管「什么时候发、发不发」，
 * 两关都留着，只是不让人多跑一趟。
 */
export async function applyApprovedReview(
  itemId: string,
  actor: { id: string; name: string },
  note?: string
): Promise<{ ok: boolean; message: string; masterId?: string; entryIds?: string[] }> {
  const db = await getDb();

  // 2026-12-29 评审整改（P1-2）：整个「抢占 → 落库 → 回填」放进一个事务，
  // 抢占用条件更新（status 必须是 pending / approved）。并发、重复点击、跨标签页
  // 同时点通过时，只有第一个请求能拿到行，其余直接返回「已处理」，
  // 不会插出第二份母版与排期。
  return db.transaction(async (tx) => {
    const claimed = await tx
      .update(aiReviewItems)
      .set({
        status: 'approved',
        reviewedBy: actor.id,
        reviewedAt: new Date().toISOString(),
        reviewNote: note ?? null,
      })
      .where(
        and(
          eq(aiReviewItems.id, itemId),
          inArray(aiReviewItems.status, ['pending', 'approved'])
        )
      )
      .returning();

    const item = claimed[0];
    if (!item) {
      const [existing] = await tx
        .select({ status: aiReviewItems.status })
        .from(aiReviewItems)
        .where(eq(aiReviewItems.id, itemId))
        .limit(1);
      if (!existing) return { ok: false, message: '待审项不存在' };
      return {
        ok: false,
        message: existing.status === 'applied' ? '该待审项已落库' : '该待审项已驳回',
      };
    }

    const payload = item.payload as AiReviewPayload | null;
    if (!payload?.master) return { ok: false, message: '待审项内容缺失' };

    const m = payload.master;
    const [master] = await tx
      .insert(contentMasters)
      .values({
        brand: 'lunai',
        title: m.title,
        hook: m.hook,
        keyData: m.keyData,
        scenarios: m.scenarios,
        faqs: m.faqs,
        brandAnchors: m.brandAnchors,
        body: m.body,
        productSku: m.productSku,
        status: 'ready',
        geoScore: item.geoScore,
        geoDetail: item.geoDetail,
        geoCheckedAt: new Date().toISOString(),
        createdBy: actor.id,
      })
      .returning();

    const entryIds: string[] = [];
    for (const e of payload.entries) {
      const [row] = await tx
        .insert(contentEntries)
        .values({
          masterId: master.id,
          platform: e.platform,
          title: e.title,
          body: e.body,
          hashtags: e.hashtags,
          mediaIds: [],
          couponTier: 'none',
          // 直接进「待审」：M4 发布闸门的 GATE_STATUSES 含 pending_review，
          // 落库即进闸门队列，不用再回工坊手工点「提交待审」。
          status: 'pending_review',
          plannedAt: e.plannedAt,
          notes: `AI 员工产出 · 已过审核台，等发布闸门审核 · ${item.sourceNote ?? ''}`.slice(0, 500),
          ownerId: actor.id,
        })
        .returning();
      entryIds.push(row.id);
    }

    await tx
      .update(aiReviewItems)
      .set({
        status: 'applied',
        reviewedBy: actor.id,
        reviewedAt: new Date().toISOString(),
        reviewNote: note ?? null,
        appliedRefs: { masterId: master.id, entryIds },
      })
      .where(eq(aiReviewItems.id, itemId));

    return {
      ok: true,
      message: `已落库：1 个母版 + ${entryIds.length} 个平台条目（已进入 M4 发布闸门待审）`,
      masterId: master.id,
      entryIds,
    };
  });
}

/** 审核驳回 */
/**
 * 把已驳回的待审项重新放回待审（BOSS 改主意时用）
 *
 * 与「重新跑一遍 AI」的区别：这是把同一篇稿子放回去继续审；
 * 若想让它按新角度重写，走「驳回」即可 —— rejected 不算已覆盖，AI 下轮会重新选它。
 */
export async function reopenReview(
  itemId: string,
  actor: { id: string; name: string },
  note?: string
): Promise<{ ok: boolean; message: string }> {
  const db = await getDb();
  const [item] = await db.select().from(aiReviewItems).where(eq(aiReviewItems.id, itemId)).limit(1);
  if (!item) return { ok: false, message: '待审项不存在' };
  if (item.status === 'applied') return { ok: false, message: '已落库的待审项不能重新提交' };
  if (item.status === 'pending') return { ok: false, message: '该待审项已在待审队列中' };

  await db
    .update(aiReviewItems)
    .set({
      status: 'pending',
      reviewedBy: actor.id,
      reviewedAt: new Date().toISOString(),
      reviewNote: note ?? '重新提交审核',
    })
    .where(eq(aiReviewItems.id, itemId));
  return { ok: true, message: '已重新放回待审队列' };
}

/**
 * 从驳回意见里识别「要把 X 换成 Y」这类措辞替换要求，检查重写稿里 X 是否已基本消失。
 *
 * 只识别明确的替换句式，避免误判：
 *   「把星野全改成路耐」→ old=星野 new=路耐
 *   「星野统一叫路耐」→ old=星野 new=路耐
 *   「别再用星野」→ old=星野
 *   「不要提星野」→ old=星野
 *
 * 判定：若 old 词在重写稿里出现次数 ≥ 3（且占比明显），视为没替换到位。
 * 命中不了句式就返回空数组 —— 宁可漏检，不要误伤正常的重写。
 *
 * ⚠️ 旧系列名（星野/凌云/风行）走单独一条判定（2026-12-30 品牌口径统一后）：
 *   这类词在事实源里**已经不存在**了，替换就该彻底替换成事实卡里的现行产品名，
 *   不能变成「路耐星野」这种拼接词 —— 拼接出来的名字 AI 引擎交叉验证时会判为信息不一致。
 */
function checkWordingFeedback(
  feedback: string,
  draft: string,
  vars: Record<string, string> = {}
): string[] {
  // 审核人常把词加引号（「凌云」「星野」），正则里的字符类不含引号，
  // 不先剥掉就匹配不到 —— 所以先把各类引号去掉再匹配。
  const fb = (feedback || '').trim().replace(/[「」『』“”"'《》]/g, '');
  if (!fb) return [];

  // ⚠️ 旧词组必须用非贪婪 + 后置可选「全部/全」，否则「把星野全改成路耐」会捕获成「星野全」
  const patterns: { re: RegExp; old: string }[] = [
    { re: /把\s*([\u4e00-\u9fa5A-Za-z0-9]{2,12}?)(?:全部|全都|全)?\s*(?:改|换|替换|统一)(?:成|为)\s*([\u4e00-\u9fa5A-Za-z0-9]{2,12})/g, old: '' },
    { re: /([\u4e00-\u9fa5A-Za-z0-9]{2,12}?)\s*统一(?:叫|称为|改成|写成)\s*([\u4e00-\u9fa5A-Za-z0-9]{2,12})/g, old: '' },
    { re: /(?:别|不要|不用|禁止)(?:再)?(?:提|用|叫|写)\s*([\u4e00-\u9fa5A-Za-z0-9]{2,12})/g, old: '' },
  ];

  // 记录「旧词 → 新词」的对应关系（第一、二式能拿到新词）
  const olds = new Map<string, string>();
  for (const p of patterns) {
    let m: RegExpExecArray | null;
    p.re.lastIndex = 0;
    while ((m = p.re.exec(fb)) !== null) {
      const old = m[1].trim();
      const neu = (m[2] ?? '').trim();
      if (old) olds.set(old, neu);
    }
  }
  if (olds.size === 0) return [];

  const leftovers: string[] = [];
  const draftLen = Math.max(draft.length, 1);
  // 事实源里的正式产品名（改这些名会与参数/SKU 对不上）
  const productNames = (vars.productNames ?? '')
    .split(/[、,，|]/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 2);

  for (const [old, neu] of olds) {
    if (old.length < 2) continue;
    const count = (draft.match(new RegExp(old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
    if (count < 3 || count / draftLen <= 0.002) continue;

    // 旧系列名（星野/凌云/风行）：事实源里已无此名 → 必须彻底消失，
    // 不能变成「路耐星野」这种拼接。出现即视为没落实意见。
    if ((LEGACY_SERIES_NAMES as readonly string[]).includes(old)) {
      leftovers.push(old);
      continue;
    }

    // 新词是产品名 → 真替换，旧词应消失
    if (neu && productNames.includes(neu)) {
      leftovers.push(old);
      continue;
    }
    // 新词是品牌/前缀 → 产品名要保留，但每处产品名前都应出现该前缀。
    // 判据：正文中出现「前缀 + 旧词」的次数应不少于旧词总次数（允许少量漏网）
    if (neu) {
      const withPrefix = (draft.match(new RegExp(neu.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
      if (withPrefix < count - 1) leftovers.push(old);
    } else {
      // 没给新词（「别再用 X」）→ 旧词应基本消失
      leftovers.push(old);
    }
  }
  return leftovers;
}

/**
 * 按驳回意见重写（2026-12-29 BOSS 要求）
 *
 * 闭环：驳回（带意见）→ AI 按意见重写同一篇 → 重新进待审 → 再审。
 *
 * 与「reopen」的区别：
 *   reopen  —— 把原稿放回待审，改的活由人来做；
 *   rewrite —— AI 拿「驳回意见 + 上一版原稿」重新写一版，产出新稿再送审。
 *
 * 关键约束：
 *   - 重写必须过与首次生成同一套闸门：事实越界检查 + GEO 巡检 75 分门槛，
 *     不达标就不提交（避免「AI 重写得更差」还占审核位）；
 *   - 重写失败时**不动原记录**（仍保持 rejected），审核人可以再试或手动改；
 *   - 驳回意见为空时直接拒绝并提示 —— 没有方向让模型改，等于随机重写。
 */
export async function rewriteRejected(
  itemId: string,
  actor: { id: string; name: string }
): Promise<{ ok: boolean; message: string; geoScore?: number }> {
  const db = await getDb();
  const [item] = await db.select().from(aiReviewItems).where(eq(aiReviewItems.id, itemId)).limit(1);
  if (!item) return { ok: false, message: '待审项不存在' };
  if (item.status === 'applied') return { ok: false, message: '已落库的内容不能重写' };
  if (item.status === 'pending') {
    return { ok: false, message: '该待审项正在待审队列中，无需重写' };
  }

  const feedback = (item.reviewNote ?? '').trim();
  if (!feedback) {
    return {
      ok: false,
      message: '这条驳回没有填意见 —— AI 不知道该改什么。请先在审核意见里写清要求，再点重写',
    };
  }

  const oldPayload = item.payload as AiReviewPayload | null;
  if (!oldPayload?.master) return { ok: false, message: '原稿数据缺失，无法重写' };

  const vars = await brandVarsMap();
  const factCard = buildFactCard(vars);
  const templates = await getPlatformTemplates();
  const oldMaster = oldPayload.master;

  // 上一版原稿（Markdown）—— 让模型在原稿基础上改，而不是从头写
  const previousDraft = composeMasterText({
    hook: oldMaster.hook,
    productSku: oldMaster.productSku,
    keyData: oldMaster.keyData,
    scenarios: oldMaster.scenarios,
    faqs: oldMaster.faqs,
    brandAnchors: oldMaster.brandAnchors,
    body: oldMaster.body,
  });

  const written = await writeMaster({
    titleHint: oldMaster.title,
    targetQuestion: item.sourceRef ?? oldMaster.title,
    angle: item.sourceNote ?? '',
    factCard,
    productSku: oldMaster.productSku,
    reviewFeedback: feedback,
    previousDraft,
  });
  if (!written.ok || !written.master) {
    return { ok: false, message: `重写失败：${written.error ?? '模型未返回可用内容'}` };
  }

  const master: AiReviewMaster = written.master;
  const masterText = composeMasterText({
    hook: master.hook,
    productSku: master.productSku,
    keyData: master.keyData,
    scenarios: master.scenarios,
    faqs: master.faqs,
    brandAnchors: master.brandAnchors,
    body: master.body,
  });

  const factIssues = [
    ...findFactIssues(masterText, vars),
    ...findLegacyNameIssues(masterText),
  ];
  const scan = scanAndSummarize(masterText);
  if (scan.score < GEO_SCORE_FLOOR) {
    return {
      ok: false,
      message: `重写后 GEO 巡检只有 ${scan.score} 分（低于 ${GEO_SCORE_FLOOR} 分门槛），未提交，请调整驳回意见或人工改写`,
    };
  }

  // 措辞替换类意见的机械校验：意见里点名要换掉的词，若在重写稿里仍大量出现 → 判定没改到位
  //
  // ⚠️ 区分两种意图（事实源决定）：
  //   「把某产品改成路耐」→ Y 是品牌前缀，不是产品名 → 产品名必须保留，只校验「是否每处都加了前缀」；
  //   「把某产品改成另一个产品名」→ Y 是另一个产品名 → 这是真替换，旧词应基本消失。
  // 一律按「旧词必须消失」判定会误伤前者（产品名本来就带前缀，改了反而违背事实卡）。
  // 旧系列名（星野/凌云/风行）是第三种情况：事实源里已无此名 → 必须彻底消失，单独判定。
  const leftover = checkWordingFeedback(feedback, masterText, {
    ...vars,
    productNames: productNameList(),
  });
  if (leftover.length > 0) {
    return {
      ok: false,
      message: `重写稿里「${leftover.join('、')}」仍然大量出现，意见似乎没落实 —— 未提交。可把驳回意见写得更具体，或用「我自己改」自己处理`,
    };
  }

  // 旧系列名是硬红线：产品对外一律称「路耐」，重写稿里出现旧名一律不提交，
  // 不走「标红让人判断」—— 品牌口径不是可选项。
  const legacyIssues = findLegacyNameIssues(masterText);
  if (legacyIssues.length > 0) {
    return {
      ok: false,
      message: `重写稿里仍有已废弃的产品名（${legacyIssues.join('；')}）—— 未提交。产品对外一律称「路耐」，请把驳回意见写明「旧名改成路耐 X」`,
    };
  }

  // 平台适配：沿用原稿的平台组合（内容定位不变，只改写法）
  const platforms = (oldPayload.entries ?? []).map((e) => e.platform);
  const adapted = adaptForPlatforms(
    master,
    platforms.length ? platforms : ['xiaohongshu'],
    templates,
    vars
  );

  // 排期：重写稿沿用原稿的 plannedAt（已被审核否决的时段不必再改），
  // 若原稿没有排期信息，则补一个本周空位
  const oldSlots = new Map((oldPayload.entries ?? []).map((e) => [e.platform, e.plannedAt]));
  const weekStart = weekStartOf(todayShanghai());
  const fallbackSlots = platforms.length
    ? await planSlots(platforms, weekStart, new Set<string>(), todayShanghai())
    : [];

  const entries: AiReviewEntry[] = [];
  const skippedPlatforms: string[] = [];
  for (const a of adapted) {
    const plannedAt = oldSlots.get(a.platform) ?? fallbackSlots.find((s) => s.platform === a.platform)?.plannedAt;
    if (!plannedAt) {
      skippedPlatforms.push(a.label);
      continue;
    }
    const bad = scanForbiddenWords(
      `${a.title}\n${a.body}\n${(a.hashtags ?? []).join(' ')}`,
      a.platform
    );
    const warnings = [...a.warnings];
    if (bad.length > 0) warnings.push(`违禁词（${a.label}）：${bad.join('、')}`);
    entries.push({
      platform: a.platform,
      label: a.label,
      title: a.title,
      body: a.body,
      hashtags: a.hashtags,
      plannedAt,
      warnings,
    });
  }

  if (entries.length === 0) {
    return { ok: false, message: '重写成功但没有可用平台排期，未提交' };
  }

  const payload: AiReviewPayload = {
    master,
    entries,
    model: written.model,
    factCard: factCard.slice(0, 4000),
    warnings: [
      ...written.warnings,
      ...entries.flatMap((e) => e.warnings),
      ...(skippedPlatforms.length > 0 ? [`排期已满，未铺平台：${skippedPlatforms.join('、')}`] : []),
      `本稿由 AI 按驳回意见重写（原意见：${feedback.slice(0, 200)}）`,
    ],
  };

  // 覆盖 payload 与状态 → 回到待审，等待再次审核
  await db
    .update(aiReviewItems)
    .set({
      title: master.title,
      payload,
      geoScore: scan.score,
      geoDetail: { results: scan.results, scannedAt: new Date().toISOString() },
      factIssues,
      status: 'pending',
      reviewedBy: actor.id,
      reviewedAt: new Date().toISOString(),
      reviewNote: `已按意见重写（${feedback.slice(0, 200)}）`,
    })
    .where(eq(aiReviewItems.id, itemId));

  return {
    ok: true,
    message: `已按驳回意见重写并重新送审（GEO ${scan.score} 分${factIssues.length ? `，事实越界 ${factIssues.length} 处` : ''}）`,
    geoScore: scan.score,
  };
}

export async function rejectReview(
  itemId: string,
  actor: { id: string; name: string },
  note?: string
): Promise<{ ok: boolean; message: string }> {
  const db = await getDb();
  // 条件更新：只有 pending / approved 能被驳回，避免与「通过并落库」竞态
  const updated = await db
    .update(aiReviewItems)
    .set({
      status: 'rejected',
      reviewedBy: actor.id,
      reviewedAt: new Date().toISOString(),
      reviewNote: note ?? null,
    })
    .where(
      and(
        eq(aiReviewItems.id, itemId),
        inArray(aiReviewItems.status, ['pending', 'approved'])
      )
    )
    .returning({ id: aiReviewItems.id });

  if (updated.length === 0) {
    const [existing] = await db
      .select({ status: aiReviewItems.status })
      .from(aiReviewItems)
      .where(eq(aiReviewItems.id, itemId))
      .limit(1);
    if (!existing) return { ok: false, message: '待审项不存在' };
    return {
      ok: false,
      message: existing.status === 'applied' ? '已落库的待审项不能驳回' : '该待审项已驳回',
    };
  }
  return { ok: true, message: '已驳回' };
}

/** 待审列表 */
export async function listReviews(opts: { status?: string; limit?: number } = {}) {
  const db = await getDb();
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const rows = opts.status
    ? await db
        .select()
        .from(aiReviewItems)
        .where(eq(aiReviewItems.status, opts.status))
        .orderBy(descCreatedAt())
        .limit(limit)
    : await db.select().from(aiReviewItems).orderBy(descCreatedAt()).limit(limit);
  return rows;
}

function descCreatedAt() {
  return desc(aiReviewItems.createdAt);
}

/** 最近日报 */
export async function listDailyReports(limit = 14) {
  const db = await getDb();
  return db
    .select()
    .from(aiDailyReports)
    .orderBy(desc(aiDailyReports.reportDate))
    .limit(Math.min(Math.max(limit, 1), 60));
}

/** 待审计数（审核台角标） */
export async function countPendingReviews(): Promise<number> {
  const db = await getDb();
  const [r] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(aiReviewItems)
    .where(eq(aiReviewItems.status, 'pending'));
  return Number(r?.c ?? 0);
}
