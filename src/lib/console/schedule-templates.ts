/**
 * M1-3 · 批量生成排期（周模板一键铺 7 天）
 *
 * 这是纯函数层（无数据库依赖），前后端共用：
 *   - 内置周模板（3 档节奏，见 TEMPLATE_PRESETS）
 *   - 模板槽位校验（validateSlots）
 *   - 「模板 × 母版池 × 本周已有条目」→ 生成计划（buildSlotPlan）
 *
 * 语义约定：
 *   - day：1 = 周一 … 7 = 周日（与 content-dates 的周起点周一一致）
 *   - 时间一律按北京时间（Asia/Shanghai）解释，落库转 UTC ISO
 *   - 母版按「槽位顺序」轮流分配（slotIndex % masters.length），
 *     跳过的槽位不改变分配 —— 重复预览/重跑结果稳定
 *   - 该平台当天已有未取消条目 → 该槽位跳过（不覆盖人的既有安排）
 */

import { isPlatformKey, platformLabel } from './platforms';
import type { ScheduleSlot } from '@/storage/database/shared/schema';
import { addDays, weekdayLabel } from './content-dates';

export interface TemplatePreset {
  id: string;
  name: string;
  desc: string;
  builtin: true;
  slots: ScheduleSlot[];
}

/** 内置周模板（只读，不入库） */
export const TEMPLATE_PRESETS: TemplatePreset[] = [
  {
    id: 'builtin:steady',
    name: '稳健起步 · 每周 6 条',
    desc: '1 人也能跑：隔天一条，先保证不断更',
    builtin: true,
    slots: [
      { day: 1, time: '12:00', platform: 'xiaohongshu', note: '本周主打图文' },
      { day: 3, time: '19:30', platform: 'douyin' },
      { day: 4, time: '12:00', platform: 'moments' },
      { day: 5, time: '18:30', platform: 'shipinhao' },
      { day: 6, time: '10:30', platform: 'dianping' },
      { day: 7, time: '20:00', platform: 'wechat_mp' },
    ],
  },
  {
    id: 'builtin:standard',
    name: '标准节奏 · 每周 14 条',
    desc: '每天 2 条，九个平台 7 天全覆盖',
    builtin: true,
    slots: [
      { day: 1, time: '12:00', platform: 'xiaohongshu' },
      { day: 1, time: '19:30', platform: 'weibo' },
      { day: 2, time: '12:00', platform: 'moments' },
      { day: 2, time: '18:30', platform: 'douyin' },
      { day: 3, time: '12:00', platform: 'xiaohongshu' },
      { day: 3, time: '19:30', platform: 'shipinhao' },
      { day: 4, time: '12:00', platform: 'dianping' },
      { day: 4, time: '19:30', platform: 'douyin' },
      { day: 5, time: '12:00', platform: 'meituan' },
      { day: 5, time: '18:30', platform: 'shipinhao' },
      { day: 6, time: '10:30', platform: 'xiaohongshu' },
      { day: 6, time: '15:00', platform: 'dianping' },
      { day: 7, time: '12:00', platform: 'moments' },
      { day: 7, time: '20:00', platform: 'wechat_mp' },
    ],
  },
  {
    id: 'builtin:sprint',
    name: '冲刺打样 · 每周 21 条',
    desc: '每天 3 条，活动周 / 新品上市周用',
    builtin: true,
    slots: [
      { day: 1, time: '09:00', platform: 'weibo' },
      { day: 1, time: '12:00', platform: 'xiaohongshu' },
      { day: 1, time: '19:30', platform: 'douyin' },
      { day: 2, time: '09:00', platform: 'weibo' },
      { day: 2, time: '12:00', platform: 'moments' },
      { day: 2, time: '18:30', platform: 'douyin' },
      { day: 3, time: '09:00', platform: 'xiaohongshu' },
      { day: 3, time: '12:00', platform: 'meituan' },
      { day: 3, time: '19:30', platform: 'shipinhao' },
      { day: 4, time: '09:00', platform: 'dianping' },
      { day: 4, time: '12:00', platform: 'xiaohongshu' },
      { day: 4, time: '19:30', platform: 'douyin' },
      { day: 5, time: '09:00', platform: 'weibo' },
      { day: 5, time: '12:00', platform: 'meituan' },
      { day: 5, time: '18:30', platform: 'shipinhao' },
      { day: 6, time: '10:30', platform: 'xiaohongshu' },
      { day: 6, time: '15:00', platform: 'dianping' },
      { day: 6, time: '19:00', platform: 'douyin' },
      { day: 7, time: '11:00', platform: 'moments' },
      { day: 7, time: '16:00', platform: 'shipinhao' },
      { day: 7, time: '20:00', platform: 'wechat_mp' },
    ],
  },
];

export function findPreset(id: string): TemplatePreset | undefined {
  return TEMPLATE_PRESETS.find((p) => p.id === id);
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface SlotInput {
  day?: unknown;
  time?: unknown;
  platform?: unknown;
  note?: unknown;
}

/** 模板槽位校验：返回规范化后的槽位数组或错误信息 */
export function validateSlots(raw: unknown): { ok: true; slots: ScheduleSlot[] } | { ok: false; message: string } {
  if (!Array.isArray(raw)) return { ok: false, message: 'slots 必须是数组' };
  if (raw.length === 0) return { ok: false, message: '至少要有 1 个时段槽位' };
  if (raw.length > 40) return { ok: false, message: '一个模板最多 40 个时段槽位' };

  const out: ScheduleSlot[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const it = raw[i] as SlotInput;
    const where = `第 ${i + 1} 个槽位`;
    if (typeof it !== 'object' || it === null) return { ok: false, message: `${where}格式不对` };
    const day = Number(it.day);
    if (!Number.isInteger(day) || day < 1 || day > 7) {
      return { ok: false, message: `${where}：day 须为 1-7（1=周一）` };
    }
    const time = typeof it.time === 'string' ? it.time.trim() : '';
    if (!TIME_RE.test(time)) return { ok: false, message: `${where}：time 须为 HH:MM` };
    const platform = typeof it.platform === 'string' ? it.platform.trim() : '';
    if (!isPlatformKey(platform)) return { ok: false, message: `${where}：未注册的平台键 ${platform || '(空)'}` };
    const key = `${day}|${time}|${platform}`;
    if (seen.has(key)) return { ok: false, message: `${where}：同一时间同一平台重复` };
    seen.add(key);
    const note = typeof it.note === 'string' && it.note.trim() ? it.note.trim().slice(0, 60) : undefined;
    out.push({ day, time, platform, ...(note ? { note } : {}) });
  }
  return { ok: true, slots: out };
}

/** 排序：按天 → 时间 → 平台键 */
export function sortSlots(slots: ScheduleSlot[]): ScheduleSlot[] {
  return [...slots].sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day;
    if (a.time !== b.time) return a.time.localeCompare(b.time);
    return a.platform.localeCompare(b.platform);
  });
}

export interface PlanMaster {
  id: string;
  title: string;
}

export interface PlanExisting {
  platform: string;
  plannedAt: string | null;
  status: string;
}

export interface PlanRow {
  /** 槽位在排序后模板里的下标（母版轮换按它算） */
  index: number;
  date: string;
  day: number;
  weekday: string;
  time: string;
  /** UTC ISO，落库用 */
  plannedAt: string;
  platform: string;
  platformLabel: string;
  masterId: string;
  masterTitle: string;
  title: string;
  note?: string;
  action: 'create' | 'skip';
  skipReason?: string;
}

export interface PlanSummary {
  total: number;
  willCreate: number;
  willSkip: number;
  byPlatform: Record<string, number>;
  byDate: Record<string, number>;
}

function dateOfWeek(weekStart: string, day: number): string {
  return addDays(weekStart, day - 1);
}

/**
 * 生成一键铺排计划
 *
 * @param weekStart 该周周一 YYYY-MM-DD
 * @param slots     模板槽位（顺序不重要，内部按 day/time 排）
 * @param masters   母版池（非空；按给定顺序轮流）
 * @param existing  本周已有条目（用于跳过同平台同天已在排的槽位）
 */
export function buildSlotPlan(
  weekStart: string,
  slots: ScheduleSlot[],
  masters: PlanMaster[],
  existing: PlanExisting[]
): { rows: PlanRow[]; summary: PlanSummary } {
  const sorted = sortSlots(slots);

  // 该平台当天已被占用的条目数（不含已取消）
  const occupied = new Map<string, number>();
  for (const e of existing) {
    if (!e.plannedAt) continue;
    if (e.status === 'cancelled') continue;
    const d = new Date(new Date(e.plannedAt).getTime() + 8 * 3600_000).toISOString().slice(0, 10);
    const key = `${d}|${e.platform}`;
    occupied.set(key, (occupied.get(key) ?? 0) + 1);
  }

  const rows: PlanRow[] = [];
  const byPlatform: Record<string, number> = {};
  const byDate: Record<string, number> = {};

  sorted.forEach((slot, i) => {
    const date = dateOfWeek(weekStart, slot.day);
    const plannedAt = new Date(`${date}T${slot.time}:00+08:00`).toISOString();
    const master = masters[i % masters.length];
    const taken = occupied.get(`${date}|${slot.platform}`) ?? 0;
    const row: PlanRow = {
      index: i,
      date,
      day: slot.day,
      weekday: weekdayLabel(date),
      time: slot.time,
      plannedAt,
      platform: slot.platform,
      platformLabel: platformLabel(slot.platform),
      masterId: master.id,
      masterTitle: master.title,
      title: master.title.slice(0, 200),
      ...(slot.note ? { note: slot.note } : {}),
      action: taken > 0 ? 'skip' : 'create',
      ...(taken > 0 ? { skipReason: `${platformLabel(slot.platform)} 当天已排 ${taken} 条` } : {}),
    };
    rows.push(row);
    if (row.action === 'create') {
      byPlatform[slot.platform] = (byPlatform[slot.platform] ?? 0) + 1;
      byDate[date] = (byDate[date] ?? 0) + 1;
    }
  });

  const willCreate = rows.filter((r) => r.action === 'create').length;
  return {
    rows,
    summary: {
      total: rows.length,
      willCreate,
      willSkip: rows.length - willCreate,
      byPlatform,
      byDate,
    },
  };
}
