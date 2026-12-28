/**
 * 内容中台 · 日期工具（M1 周排期视图 / M2 母版）
 *
 * 统一以 Asia/Shanghai 为业务时区：
 *   服务器进程时区不可依赖（构建机/容器多为 UTC），所有「某天」的判定
 *   一律显式加 8 小时偏移后再取日期部分，不依赖本地 TZ。
 *   中国无夏令时，固定 +08:00 安全。
 */

export const SH_OFFSET_MS = 8 * 3600 * 1000;

/** 任意时间 → 上海时区的 YYYY-MM-DD */
export function shanghaiDateStr(d: Date | string): string {
  const t = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(t.getTime())) return '';
  return new Date(t.getTime() + SH_OFFSET_MS).toISOString().slice(0, 10);
}

/** 校验 YYYY-MM-DD，返回是否合法 */
export function isDateStr(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === s;
}

/** 在日期串上加减天数（纯 UTC 运算，不受时区影响） */
export function addDays(dateStr: string, n: number): string {
  const t = new Date(`${dateStr}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** 该日期所在周的周一（周一为一周起点，与国内运营口径一致） */
export function weekStartOf(dateStr: string): string {
  const t = new Date(`${dateStr}T00:00:00Z`);
  const dow = t.getUTCDay(); // 0 = 周日
  const offset = (dow + 6) % 7;
  return addDays(dateStr, -offset);
}

/** 周一 → 周一至周日 7 个日期串 */
export function weekDays(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** 该日期的 00:00:00+08:00 → Date */
export function dayStart(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00+08:00`);
}

const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function weekdayLabel(dateStr: string): string {
  const t = new Date(`${dateStr}T00:00:00Z`);
  return WEEKDAY_CN[t.getUTCDay()];
}

/** 今天的上海日期 */
export function todayShanghai(): string {
  return shanghaiDateStr(new Date());
}

/** ISO 时间串是否合法（可解析） */
export function isValidDateTime(s: unknown): s is string {
  if (typeof s !== 'string' || !s.trim()) return false;
  return !Number.isNaN(new Date(s).getTime());
}

/** 周范围（含 7 天）的 [startIso, endExclusiveIso) */
export function weekRangeIso(weekStart: string): { from: string; to: string } {
  return {
    from: dayStart(weekStart).toISOString(),
    to: dayStart(addDays(weekStart, 7)).toISOString(),
  };
}
