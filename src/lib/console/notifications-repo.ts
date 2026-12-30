/**
 * M9 通知中心 · 数据访问层 + 调度
 *
 * 调度（dispatchNotifications）是幂等的：每个事件有唯一 dedupeKey，
 * 上一 minute 已经生成过的事件 onConflictDoNothing 直接跳过，不会重复推送。
 * 触发方式：
 *   - 生产 crontab 每 2 分钟请求 GET /api/cron/console-notify?token=…
 *   - 通知页「立即检查并推送」按钮（POST /api/console/notifications/dispatch）
 *
 * 事件源：
 *   due_reminder   闸门 dueSoon 桶（30 分钟内到点、还没发）—— 含待审条目（文案提示先审核）
 *   overdue        闸门 overdue 桶（已过计划时间未发）
 *   publish_failed 条目状态 = failed
 *   import_missing 昨天有已发布内容、但昨天指标一条都没导入
 *   geo_alert      母版 GEO 得分 < 75
 *   geo_citation   GEO 探测引用率环比下滑 ≥15 个百分点或低于 30% 警戒线
 */

import { getDb } from '@/storage/database';
import { and, asc, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import {
  consoleNotifications,
  consoleSettings,
  contentEntries,
  contentMasters,
  geoProbes,
  type ConsoleNotification,
} from '@/storage/database/shared/schema';
import { getGate } from './publish-repo';
import { citationAlert, citationRate } from './geo';
import { hasMetricsForDate } from './metrics-repo';
import {
  buildFeishuMessage,
  fmtBeijing,
  parseFeishuConfig,
  sendFeishuText,
  maskWebhookUrl,
  type FeishuConfig,
} from './notify';
import { platformLabel } from './platforms';
import { ENTRY_STATUS_META, type EntryStatus } from './content-status';
import { addDays, dayStart, todayShanghai } from './content-dates';

const SETTING_KEY = 'feishu_webhook';

/** ── 配置 ─────────────────────────────────────────────── */

export async function getFeishuConfig(): Promise<FeishuConfig | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(consoleSettings)
    .where(eq(consoleSettings.key, SETTING_KEY))
    .limit(1);
  return parseFeishuConfig(row?.value ?? null);
}

/**
 * 保存飞书机器人配置
 *
 * ⚠️ 2026-12-29 修复：webhook 未配置期间产生的通知会被标成 'skipped'（仅站内），
 *    而 'skipped' 原本是终态 —— 配置恢复后这些历史通知**永远不会补推**。
 *    现在每次保存配置（新增或修改）时，把 skipped 的通知重置回 'pending'，
 *    由下一轮 dispatch 统一补推。清除配置（cfg=null）时不做这件事。
 */
export async function saveFeishuConfig(cfg: FeishuConfig | null, userId: string) {
  const db = await getDb();
  if (cfg === null) {
    await db.delete(consoleSettings).where(eq(consoleSettings.key, SETTING_KEY));
    return;
  }
  const value = JSON.stringify(cfg);
  await db
    .insert(consoleSettings)
    .values({ key: SETTING_KEY, value, updatedBy: userId, updatedAt: sql`now()` })
    .onConflictDoUpdate({
      target: consoleSettings.key,
      set: { value, updatedBy: userId, updatedAt: sql`now()` },
    });

  // 配置恢复 → skipped 的历史通知重新排队（下一轮 dispatch 会推）
  // 2026-12-29（P2-7）：只重排最近 7 天的，避免把很久以前的通知成批翻出来重推
  const since = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
  const reset = await db
    .update(consoleNotifications)
    .set({ feishuStatus: 'pending', feishuError: null })
    .where(
      and(
        eq(consoleNotifications.feishuStatus, 'skipped'),
        gte(consoleNotifications.createdAt, since)
      )
    );
  const resetCount = reset.rowCount ?? 0;
  if (resetCount > 0) {
    console.log(`[notify] webhook 已配置，${resetCount} 条历史站内通知重新排队待推`);
  }
}

export async function getFeishuStatus(): Promise<{
  configured: boolean;
  webhookMasked: string | null;
  hasSecret: boolean;
}> {
  const cfg = await getFeishuConfig();
  return {
    configured: !!cfg,
    webhookMasked: cfg ? maskWebhookUrl(cfg.webhookUrl) : null,
    hasSecret: !!cfg?.secret,
  };
}

/** ── 查询 / 已读 ──────────────────────────────────────── */

/**
 * 直接创建一条通知（2026-12-29 AI 员工日报用）
 *
 * 与 dispatchNotifications 的区别：后者是「调度器」—— 从排期/指标/GEO 状态派生事件，
 * 批量落库再推飞书。本函数是「生产者」—— 由外部程序（AI 员工）直接投递一条既定内容。
 * 两者共用同一张表与同一条飞书推送链路（M9 通知中心的 dispatch 会把 pending 的推出去）。
 *
 * dedupeKey 唯一：同日重复调用不会产生重复通知。
 */
export async function createNotification(input: {
  kind: string;
  level?: 'info' | 'warn' | 'danger';
  title: string;
  body?: string;
  link?: string;
  entryId?: string | null;
  dedupeKey: string;
}): Promise<{ ok: boolean; id?: string; created: boolean }> {
  const db = await getDb();
  const cfg = await getFeishuConfig();
  const inserted = await db
    .insert(consoleNotifications)
    .values({
      kind: input.kind,
      level: input.level ?? 'info',
      title: input.title.slice(0, 200),
      body: input.body ?? null,
      link: input.link ?? null,
      entryId: input.entryId ?? null,
      dedupeKey: input.dedupeKey.slice(0, 160),
      feishuStatus: cfg ? 'pending' : 'skipped',
    })
    .onConflictDoNothing({ target: consoleNotifications.dedupeKey })
    .returning({ id: consoleNotifications.id });
  const row = inserted[0];
  return { ok: true, id: row?.id, created: !!row };
}

export async function listNotifications(limit = 50): Promise<ConsoleNotification[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(consoleNotifications)
    .orderBy(desc(consoleNotifications.createdAt))
    .limit(Math.min(limit, 200));
  return rows as ConsoleNotification[];
}

export async function countUnread(): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(consoleNotifications)
    .where(isNull(consoleNotifications.readAt));
  return Number(row?.c ?? 0);
}

export async function markNotificationsRead(opts: { ids?: string[]; all?: boolean }): Promise<number> {
  const db = await getDb();
  const nowSql = sql`now()`;
  if (opts.all) {
    const out = await db
      .update(consoleNotifications)
      .set({ readAt: nowSql })
      .where(isNull(consoleNotifications.readAt))
      .returning({ id: consoleNotifications.id });
    return out.length;
  }
  const ids = (opts.ids ?? []).filter(Boolean);
  if (ids.length === 0) return 0;
  const out = await db
    .update(consoleNotifications)
    .set({ readAt: nowSql })
    .where(and(isNull(consoleNotifications.readAt), inArray(consoleNotifications.id, ids)))
    .returning({ id: consoleNotifications.id });
  return out.length;
}

/** ── 调度 ─────────────────────────────────────────────── */

interface Candidate {
  kind: string;
  level: 'info' | 'warn' | 'danger';
  title: string;
  body: string;
  link: string;
  entryId?: string | null;
  dedupeKey: string;
}

export interface DispatchResult {
  created: number;
  sent: number;
  failed: number;
  pending: number;
  skipped: number;
  feishuConfigured: boolean;
}

export async function collectCandidates(now = new Date()): Promise<Candidate[]> {
  const db = await getDb();
  const today = todayShanghai();
  const yesterday = addDays(today, -1);
  const out: Candidate[] = [];

  // 1) 排期事件（复用 M4 闸门分桶，口径天然一致）
  const gate = await getGate(now);
  for (const it of gate.items) {
    if (it.status === 'published' || !it.plannedAt) continue;
    const titleShort = it.title.length > 36 ? `${it.title.slice(0, 36)}…` : it.title;
    if (it.bucket === 'dueSoon') {
      const pendingReview = it.status === 'pending_review';
      out.push({
        kind: 'due_reminder',
        level: 'warn',
        title: `${platformLabel(it.platform)} 30 分钟内到点：${titleShort}`,
        body: `${fmtBeijing(it.plannedAt)} 应发布，当前状态「${ENTRY_STATUS_META[it.status as EntryStatus]?.label ?? it.status}」。${
          pendingReview ? '还没审核 —— 到发布闸门点「审核通过」就能排进待发清单。' : '发布包已备好，复制后到平台后台发布并回填链接。'
        }`,
        link: '/console/publish',
        entryId: it.id,
        dedupeKey: `due:${it.id}:${it.plannedAt}`,
      });
    } else if (it.bucket === 'overdue') {
      out.push({
        kind: 'overdue',
        level: 'warn',
        title: `已过计划时间未发：${titleShort}`,
        body: `${platformLabel(it.platform)} 计划 ${fmtBeijing(it.plannedAt)} 发布，现在仍为「${
          ENTRY_STATUS_META[it.status as EntryStatus]?.label ?? it.status
        }」。请尽快发布或改期。`,
        link: '/console/publish',
        entryId: it.id,
        dedupeKey: `overdue:${it.id}:${it.plannedAt}`,
      });
    }
    if (it.status === 'failed') {
      out.push({
        kind: 'publish_failed',
        level: 'danger',
        title: `发布失败：${titleShort}`,
        body: `${platformLabel(it.platform)} 标记为「失败」。到发布闸门重新排队，或人工到平台后台补发。`,
        link: '/console/publish',
        entryId: it.id,
        dedupeKey: `failed:${it.id}`,
      });
    }
  }

  // 2) 昨日数据未导入（昨天有已发布内容，但指标表昨天一条都没有）
  try {
    const yStart = dayStart(yesterday).toISOString();
    const tStart = dayStart(today).toISOString();
    const pub = await db
      .select({ id: contentEntries.id })
      .from(contentEntries)
      .where(
        and(
          eq(contentEntries.status, 'published'),
          gte(contentEntries.publishedAt, yStart),
          lt(contentEntries.publishedAt, tStart)
        )
      )
      .limit(1);
    if (pub.length > 0 && !(await hasMetricsForDate(yesterday))) {
      out.push({
        kind: 'import_missing',
        level: 'info',
        title: `昨日（${yesterday}）数据还没导入`,
        body: '昨天有已发布内容，但各平台的曝光 / 互动 / 订单数据还没导进来，看板的流量与转化会是空的。',
        link: '/console/import',
        entryId: null,
        dedupeKey: `import_missing:${yesterday}`,
      });
    }
  } catch (err) {
    console.error('[notify] 检查昨日数据导入失败（跳过该类通知）', err);
  }

  // 3) GEO 低分告警（母版 < 75）
  try {
    const low = await db
      .select({
        id: contentMasters.id,
        title: contentMasters.title,
        score: contentMasters.geoScore,
      })
      .from(contentMasters)
      .where(sql`${contentMasters.geoScore} IS NOT NULL AND ${contentMasters.geoScore} < 75`)
      .limit(10);
    for (const m of low as { id: string; title: string; score: number }[]) {
      out.push({
        kind: 'geo_alert',
        level: 'danger',
        title: `GEO 低分（${m.score}）：${m.title.length > 30 ? `${m.title.slice(0, 30)}…` : m.title}`,
        body: '母版 GEO 得分低于 75，AI 引擎引用概率偏低。到内容工坊跑一次巡检，按修复建议补 FAQ 与可验证数据。',
        link: '/console/studio',
        entryId: null,
        dedupeKey: `geo:${m.id}:${m.score}`,
      });
    }
  } catch (err) {
    console.error('[notify] 检查 GEO 告警失败（跳过该类通知）', err);
  }

  // 4) GEO 引用率异常告警（M6 探测：最近一日引用率环比下滑 ≥15 个百分点，或低于 30% 警戒线）
  try {
    const daily = await db
      .select({
        runDate: geoProbes.runDate,
        total: sql<number>`count(*)::int`,
        cited: sql<number>`sum(case when ${geoProbes.cited} then 1 else 0 end)::int`,
      })
      .from(geoProbes)
      .groupBy(geoProbes.runDate)
      .orderBy(desc(geoProbes.runDate))
      .limit(4);
    if (daily.length > 0) {
      const cur = {
        runDate: daily[0].runDate,
        total: Number(daily[0].total) || 0,
        cited: Number(daily[0].cited) || 0,
      };
      const curRate = citationRate(cur.cited, cur.total);
      const prev =
        daily.length > 1
          ? {
              runDate: daily[1].runDate,
              total: Number(daily[1].total) || 0,
              cited: Number(daily[1].cited) || 0,
            }
          : null;
      const prevRate = prev ? citationRate(prev.cited, prev.total) : null;
      const alert = citationAlert(
        { rate: curRate, total: cur.total },
        prevRate === null ? null : { rate: prevRate }
      );
      if (alert) {
        out.push({
          kind: 'geo_citation',
          level: alert.level,
          title: `GEO 引用率异常：${curRate}%（${cur.runDate}）`,
          body: `${alert.reason}。当日共 ${cur.total} 次探测、被引用 ${cur.cited} 次${
            prev && prevRate !== null ? `（上一探测日 ${prev.runDate} 为 ${prevRate}%）` : ''
          }。到 GEO 监测中心查看未命中问法与同名干扰。`,
          link: '/console/geo',
          entryId: null,
          dedupeKey: `geo_citation:${cur.runDate}:${curRate}`,
        });
      }
    }
  } catch (err) {
    console.error('[notify] 检查 GEO 引用率异常失败（跳过该类通知）', err);
  }

  return out;
}

const MAX_SEND_PER_RUN = 10;
/** 单批并发推送数：串行 10 条 × 每次 HTTP 往返，是整轮耗时的主因 */
const SEND_CONCURRENCY = 4;

export async function dispatchNotifications(now = new Date()): Promise<DispatchResult> {
  const db = await getDb();
  const cfg = await getFeishuConfig();

  const candidates = await collectCandidates(now);

  let created = 0;
  if (candidates.length > 0) {
    const inserted = await db
      .insert(consoleNotifications)
      .values(
        candidates.map((c) => ({
          kind: c.kind,
          level: c.level,
          title: c.title.slice(0, 200),
          body: c.body,
          link: c.link,
          entryId: c.entryId ?? null,
          dedupeKey: c.dedupeKey.slice(0, 160),
          feishuStatus: cfg ? 'pending' : 'skipped',
        }))
      )
      .onConflictDoNothing({ target: consoleNotifications.dedupeKey })
      .returning({ id: consoleNotifications.id });
    created = inserted.length;
  }

  if (!cfg) return { created, sent: 0, failed: 0, pending: 0, skipped: created, feishuConfigured: false };

  // 取待推送的（含上次没推完的 pending）
  const pendingRows = (await db
    .select()
    .from(consoleNotifications)
    .where(eq(consoleNotifications.feishuStatus, 'pending'))
    .orderBy(asc(consoleNotifications.createdAt))
    .limit(MAX_SEND_PER_RUN)) as ConsoleNotification[];

  let sent = 0;
  let failed = 0;

  // 批内并发、批间即时落库（2026-12-29 评审整改）：
  // 之前把所有 sent/failed 的 UPDATE 放在全部批次发完之后，进程若在第 2 批中途崩溃/重启，
  // 前几批已发出去的通知仍留在 pending —— 下次调度会重复推送（每轮最多 10 条）。
  // 现在每批 Promise.all 结束就立刻落库该批结果：批内按成功/失败各一条批量 UPDATE，
  // 批间即时提交，已发的通知不会因后续崩溃而重推。
  for (let i = 0; i < pendingRows.length; i += SEND_CONCURRENCY) {
    const batch = pendingRows.slice(i, i + SEND_CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (n) => ({ id: n.id, res: await sendFeishuText(cfg, buildFeishuMessage(n)) }))
    );

    const batchSentIds: string[] = [];
    // 失败文案可能不同：按 error 分组，每组一条批量 UPDATE
    const batchFailedGroups = new Map<string, string[]>();
    for (const { id, res } of results) {
      if (res.ok) {
        sent += 1;
        batchSentIds.push(id);
      } else {
        failed += 1;
        const key = res.error || '未知错误';
        const list = batchFailedGroups.get(key);
        if (list) list.push(id);
        else batchFailedGroups.set(key, [id]);
      }
    }

    if (batchSentIds.length > 0) {
      await db
        .update(consoleNotifications)
        .set({ feishuStatus: 'sent', feishuError: null })
        .where(inArray(consoleNotifications.id, batchSentIds));
    }
    for (const [error, ids] of batchFailedGroups) {
      await db
        .update(consoleNotifications)
        .set({ feishuStatus: 'failed', feishuError: error })
        .where(inArray(consoleNotifications.id, ids));
    }
  }

  const [{ c: stillPending }] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(consoleNotifications)
    .where(eq(consoleNotifications.feishuStatus, 'pending'));

  return {
    created,
    sent,
    failed,
    pending: Number(stillPending ?? 0),
    skipped: Math.max(created - pendingRows.length, 0),
    feishuConfigured: true,
  };
}

/** 发一条测试通知（验证 webhook 通不通；失败把原因返回给调用方展示） */
export async function sendTestNotification(): Promise<{ ok: boolean; error?: string }> {
  const db = await getDb();
  const cfg = await getFeishuConfig();
  if (!cfg) return { ok: false, error: '还没配置飞书机器人 webhook' };
  const text = buildFeishuMessage({
    kind: 'test',
    title: '这是一条测试通知，说明飞书推送已打通',
    body: '到点提醒 / 发布失败 / 昨日未导入 / GEO 告警 都会推到这个群。',
    link: '/console/notifications',
  });
  const res = await sendFeishuText(cfg, text);
  await db.insert(consoleNotifications).values({
    kind: 'test',
    level: 'info',
    title: '测试通知',
    body: res.ok ? '飞书推送测试成功' : `飞书推送测试失败：${res.error}`,
    link: '/console/notifications',
    dedupeKey: `test:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    feishuStatus: res.ok ? 'sent' : 'failed',
    feishuError: res.ok ? null : res.error,
    readAt: null,
  });
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}
