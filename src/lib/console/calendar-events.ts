/**
 * M1-7 · 节假日与活动日历（纯静态数据）
 *
 * 两类节点：
 *   holiday  法定节假日（内容排班看人手：假期当天少排或只排定时）
 *   node     营销节点（内容选题看节点：提前 1-2 周铺相关主题）
 *
 * 为什么内置静态表：节假日就那几天，拉外部接口只会多一个失败点；
 * 每年年底补一次下一年的表即可。日期按国务院公布的放假时段，
 * 2027 年为预排（以正式通知为准，仅用于排期提示，不用于法定计算）。
 */

export type CalendarEventType = 'holiday' | 'node';

export interface CalendarEvent {
  /** YYYY-MM-DD */
  date: string;
  name: string;
  type: CalendarEventType;
  /** 运营建议（排期时看的一句话） */
  tip: string;
}

const HOLIDAYS: { date: string; name: string }[] = [
  // 2026
  { date: '2026-01-01', name: '元旦' },
  { date: '2026-01-02', name: '元旦假期' },
  { date: '2026-01-03', name: '元旦假期' },
  { date: '2026-02-16', name: '除夕' },
  { date: '2026-02-17', name: '春节' },
  { date: '2026-02-18', name: '春节假期' },
  { date: '2026-02-19', name: '春节假期' },
  { date: '2026-02-20', name: '春节假期' },
  { date: '2026-02-21', name: '春节假期' },
  { date: '2026-02-22', name: '春节假期' },
  { date: '2026-04-04', name: '清明' },
  { date: '2026-04-05', name: '清明假期' },
  { date: '2026-04-06', name: '清明假期' },
  { date: '2026-05-01', name: '劳动节' },
  { date: '2026-05-02', name: '劳动节假期' },
  { date: '2026-05-03', name: '劳动节假期' },
  { date: '2026-05-04', name: '劳动节假期' },
  { date: '2026-05-05', name: '劳动节假期' },
  { date: '2026-06-19', name: '端午' },
  { date: '2026-06-20', name: '端午假期' },
  { date: '2026-06-21', name: '端午假期' },
  { date: '2026-09-25', name: '中秋' },
  { date: '2026-09-26', name: '中秋假期' },
  { date: '2026-09-27', name: '中秋假期' },
  { date: '2026-10-01', name: '国庆' },
  { date: '2026-10-02', name: '国庆假期' },
  { date: '2026-10-03', name: '国庆假期' },
  { date: '2026-10-04', name: '国庆假期' },
  { date: '2026-10-05', name: '国庆假期' },
  { date: '2026-10-06', name: '国庆假期' },
  { date: '2026-10-07', name: '国庆假期' },
  // 2027（预排）
  { date: '2027-01-01', name: '元旦' },
  { date: '2027-01-02', name: '元旦假期' },
  { date: '2027-01-03', name: '元旦假期' },
  { date: '2027-02-05', name: '除夕' },
  { date: '2027-02-06', name: '春节' },
  { date: '2027-02-07', name: '春节假期' },
  { date: '2027-02-08', name: '春节假期' },
  { date: '2027-02-09', name: '春节假期' },
  { date: '2027-02-10', name: '春节假期' },
  { date: '2027-02-11', name: '春节假期' },
  { date: '2027-04-05', name: '清明' },
  { date: '2027-05-01', name: '劳动节' },
  { date: '2027-05-02', name: '劳动节假期' },
  { date: '2027-05-03', name: '劳动节假期' },
  { date: '2027-06-09', name: '端午' },
  { date: '2027-09-15', name: '中秋' },
  { date: '2027-10-01', name: '国庆' },
  { date: '2027-10-02', name: '国庆假期' },
  { date: '2027-10-03', name: '国庆假期' },
  { date: '2027-10-04', name: '国庆假期' },
  { date: '2027-10-05', name: '国庆假期' },
  { date: '2027-10-06', name: '国庆假期' },
  { date: '2027-10-07', name: '国庆假期' },
];

const NODES: { date: string; name: string; tip: string }[] = [
  { date: '2026-01-10', name: '年货节预热', tip: '保暖线 + 送礼场景，提前两周铺「过年穿什么」' },
  { date: '2026-02-14', name: '情人节', tip: '情侣款 / 送礼向（路耐鹅绒服）' },
  { date: '2026-03-01', name: '春季换季上新', tip: '轻量冲锋衣（单层）主推，通勤场景' },
  { date: '2026-03-08', name: '女神节', tip: '女款配色 + 闺蜜团购券' },
  { date: '2026-04-20', name: '五一出行预热', tip: '「出门带一件」徒步 / 骑行场景' },
  { date: '2026-05-20', name: '520', tip: '情侣款、礼盒装' },
  { date: '2026-06-01', name: '618 预热', tip: '价格锚点 + 4 档团购券说明' },
  { date: '2026-06-18', name: '618 当天', tip: '当天发 2-3 条，主推爆款' },
  { date: '2026-09-01', name: '开学季', tip: '校服 / 学生通勤线，家长向内容' },
  { date: '2026-09-15', name: '秋季换季上新', tip: '路耐 10000mm 防水冲锋衣回归主推' },
  { date: '2026-10-20', name: '双 11 预热', tip: '提前 3 周埋线、种草、加购引导' },
  { date: '2026-11-11', name: '双 11 当天', tip: '全天 3 条（早/中/晚），团购券核销提醒' },
  { date: '2026-12-12', name: '双 12', tip: '年末清仓 + 年卡促销' },
  { date: '2026-12-31', name: '跨年', tip: '年度回顾 / 新年换新' },
  { date: '2027-01-10', name: '年货节预热', tip: '保暖线 + 送礼场景' },
  { date: '2027-02-14', name: '情人节', tip: '情侣款 / 送礼向' },
  { date: '2027-03-01', name: '春季换季上新', tip: '轻量冲锋衣主推' },
  { date: '2027-03-08', name: '女神节', tip: '女款配色 + 闺蜜团购券' },
  { date: '2027-05-20', name: '520', tip: '情侣款、礼盒装' },
  { date: '2027-06-18', name: '618', tip: '爆款主推' },
  { date: '2027-09-01', name: '开学季', tip: '校服 / 通勤线' },
  { date: '2027-09-15', name: '秋季换季上新', tip: '路耐冲锋衣主推' },
  { date: '2027-11-11', name: '双 11', tip: '全天 3 条' },
  { date: '2027-12-12', name: '双 12', tip: '年末清仓 + 年卡促销' },
];

export const ALL_EVENTS: CalendarEvent[] = [
  ...HOLIDAYS.map((h) => ({
    date: h.date,
    name: h.name,
    type: 'holiday' as const,
    tip: h.name.includes('假期')
      ? '假期人手少：当天只保留已排定时的内容，非必要不新排'
      : '节前 1-2 周铺节点内容，当天发一条问候/场景向',
  })),
  ...NODES.map((n) => ({ date: n.date, name: n.name, type: 'node' as const, tip: n.tip })),
].sort((a, b) => a.date.localeCompare(b.date));

/** 取 [from, to] 闭区间内的节点（YYYY-MM-DD 字符串比较即可） */
export function eventsBetween(from: string, to: string): CalendarEvent[] {
  return ALL_EVENTS.filter((e) => e.date >= from && e.date <= to);
}

export function eventsOn(date: string): CalendarEvent[] {
  return ALL_EVENTS.filter((e) => e.date === date);
}

export const EVENT_TYPE_LABEL: Record<CalendarEventType, string> = {
  holiday: '节假日',
  node: '营销节点',
};

export const EVENT_TYPE_CLASS: Record<CalendarEventType, string> = {
  holiday: 'border-rose-200 bg-rose-50 text-rose-700',
  node: 'border-amber-200 bg-amber-50 text-amber-800',
};
