/**
 * 内容中台 · 状态与枚举常量
 *
 * 状态字符串直接入库存库（content_masters.status / content_entries.status），
 * 这里集中定义取值、中文标签、展示样式与合法流转，避免前后端各写一份。
 */

/** 母版状态 */
export type MasterStatus = 'draft' | 'ready' | 'archived';

export const MASTER_STATUS_META: Record<
  MasterStatus,
  { label: string; className: string }
> = {
  draft: { label: '草稿', className: 'border-gray-200 bg-gray-50 text-gray-600' },
  ready: { label: '可适配', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  archived: { label: '已归档', className: 'border-gray-200 bg-gray-100 text-gray-400' },
};

/** 内容条目（平台稿）状态 —— 与 M4 发布闸门共用同一状态机 */
export type EntryStatus =
  | 'draft'
  | 'pending_review'
  | 'approved'
  | 'notified'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'cancelled';

export const ENTRY_STATUS_META: Record<
  EntryStatus,
  { label: string; className: string }
> = {
  draft: { label: '草稿', className: 'border-gray-200 bg-gray-50 text-gray-600' },
  pending_review: { label: '待审', className: 'border-sky-200 bg-sky-50 text-sky-700' },
  approved: { label: '已审', className: 'border-indigo-200 bg-indigo-50 text-indigo-700' },
  notified: { label: '已提醒', className: 'border-violet-200 bg-violet-50 text-violet-700' },
  publishing: { label: '发布中', className: 'border-amber-200 bg-amber-50 text-amber-700' },
  published: { label: '已发布', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  failed: { label: '失败', className: 'border-red-200 bg-red-50 text-red-700' },
  cancelled: { label: '已取消', className: 'border-gray-200 bg-gray-100 text-gray-400' },
};

/**
 * 合法流转（M4 发布闸门按此推进）
 *   草稿 → 待审 → 已审 → 已提醒 → 发布中 → 已发布 / 失败
 * 任意非终态可 → 已取消；失败可回退到 已审 重新排队。
 */
export const ENTRY_TRANSITIONS: Record<EntryStatus, EntryStatus[]> = {
  draft: ['pending_review', 'cancelled'],
  pending_review: ['approved', 'draft', 'cancelled'],
  approved: ['notified', 'cancelled'],
  notified: ['publishing', 'approved', 'cancelled'],
  publishing: ['published', 'failed'],
  published: [],
  failed: ['approved', 'cancelled'],
  cancelled: ['draft'],
};

export function canTransition(from: EntryStatus, to: EntryStatus): boolean {
  return ENTRY_TRANSITIONS[from]?.includes(to) ?? false;
}

/** 团购档位（4 档，对应需求文档「4 档券」） */
export type CouponTier = 'none' | 't1' | 't2' | 't3';

export const COUPON_TIER_META: Record<CouponTier, { label: string }> = {
  none: { label: '不挂券' },
  t1: { label: '体验档' },
  t2: { label: '标准档' },
  t3: { label: '主推档' },
};

/**
 * 平台稿是否处于「已占用时段」。
 * 排期冲突检测（M1-5）据此判断：同平台 + 同一时段已有占位即冲突。
 */
export const OCCUPYING_STATUSES: EntryStatus[] = [
  'pending_review',
  'approved',
  'notified',
  'publishing',
  'published',
];

/**
 * 状态推进按钮文案：from → to 的动作名
 *
 * 与 ENTRY_TRANSITIONS 配套：界面上只渲染合法动作，
 * 不让人点「不能点的按钮」（点了也只会拿到 409）。
 */
export const ENTRY_ACTION_LABEL: Partial<Record<EntryStatus, Partial<Record<EntryStatus, string>>>> = {
  draft: { pending_review: '提交待审', cancelled: '取消' },
  pending_review: { approved: '审核通过', draft: '退回草稿', cancelled: '取消' },
  approved: { notified: '标记已提醒', cancelled: '取消' },
  notified: { publishing: '开始发布', approved: '撤回', cancelled: '取消' },
  publishing: { published: '标记已发布', failed: '标记失败' },
  failed: { approved: '重新排队', cancelled: '取消' },
  cancelled: { draft: '恢复草稿' },
  published: {},
};

/** 该状态下可做的动作列表（空数组 = 终态） */
export function nextActions(status: EntryStatus): { to: EntryStatus; label: string }[] {
  return (ENTRY_TRANSITIONS[status] ?? []).map((to) => ({
    to,
    label: ENTRY_ACTION_LABEL[status]?.[to] ?? ENTRY_STATUS_META[to].label,
  }));
}
