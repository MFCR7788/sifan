/**
 * M11 数据导入 · 纯函数层（CSV/TSV 解析 + 字段映射 + 校验）
 *
 * 输入：从各平台后台导出的日维度数据，整理成一张表粘贴或上传。
 *   - 分隔符自动识别：有 Tab 用 Tab（Excel 直接粘贴就是 TSV），否则逗号
 *   - 表头中文/英文别名都认（「曝光/展现」「播放/阅读」「营收(元)/金额」等）
 *   - 数字允许千分位逗号（1,234）；空单元格按 0
 *   - 平台可写中文名（抖音/小红书/视频号…）或平台键（douyin/xiaohongshu…）
 *   - 校验是「整行级」的：某一行错只丢该行，其余照常导入，错误逐行返回
 */

import { PLATFORMS, isPlatformKey, platformLabel } from './platforms';
import { isDateStr } from './content-dates';

export interface MetricRow {
  statDate: string;
  platform: string;
  impressions: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  followers: number;
  leads: number;
  orders: number;
  redemptions: number;
  revenue: number;
  note: string | null;
}

export interface RowError {
  row: number;
  message: string;
}

export type MetricField = Exclude<keyof MetricRow, 'statDate' | 'platform' | 'note'>;

export const METRIC_FIELDS: { key: MetricField; label: string; aliases: string[] }[] = [
  { key: 'impressions', label: '曝光', aliases: ['曝光', '展现', '曝光量', '展现量', 'impressions'] },
  { key: 'views', label: '播放/阅读', aliases: ['播放', '阅读', '播放量', '阅读量', '浏览量', 'views', 'plays', 'reads'] },
  { key: 'likes', label: '点赞', aliases: ['点赞', '赞', 'likes'] },
  { key: 'comments', label: '评论', aliases: ['评论', 'comments'] },
  { key: 'shares', label: '转发', aliases: ['转发', '分享', 'shares'] },
  { key: 'saves', label: '收藏', aliases: ['收藏', 'saves'] },
  { key: 'followers', label: '涨粉', aliases: ['涨粉', '新增粉丝', '涨粉数', 'followers'] },
  { key: 'leads', label: '线索', aliases: ['线索', '私信', '留资', '咨询', 'leads'] },
  { key: 'orders', label: '订单', aliases: ['订单', '成交', '订单数', 'orders'] },
  { key: 'redemptions', label: '核销', aliases: ['核销', '核销数', 'redemptions'] },
  { key: 'revenue', label: '营收(元)', aliases: ['营收', '营收元', '金额', '收入', '成交额', 'revenue'] },
];

const DATE_ALIASES = ['日期', '统计日期', 'date', 'statdate', 'stat_date'];
const PLATFORM_ALIASES = ['平台', 'platform'];
const NOTE_ALIASES = ['备注', 'note', 'remark'];

/** 平台别名：平台键 + 中文名 + 常见口语写法 */
const PLATFORM_LOOKUP: Record<string, string> = {
  ...Object.fromEntries(PLATFORMS.map((p) => [p.key.toLowerCase(), p.key])),
  ...Object.fromEntries(PLATFORMS.map((p) => [p.label, p.key])),
  点评: 'dianping',
  美团点评: 'dianping',
  公众号文章: 'wechat_mp',
  微信朋友圈: 'moments',
  视频号: 'shipinhao',
  地图: 'poi',
  高德: 'poi',
  高德地图: 'poi',
  腾讯地图: 'poi',
  百度地图: 'poi',
  poi: 'poi',
};

function normHeader(s: string): string {
  return s
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s\u3000]/g, '')
    .replace(/[（(](元|yuan|%|次|个)[)）]$/g, '')
    .replace(/[（()）]/g, '');
}

export function resolvePlatform(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (isPlatformKey(s)) return s;
  const hit = PLATFORM_LOOKUP[s] ?? PLATFORM_LOOKUP[s.toLowerCase()];
  return hit ?? null;
}

/** 日期归一化：支持 YYYY-MM-DD / YYYY/M/D / YYYY.M.D / YYYYMMDD */
export function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!m) m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return null;
  const out = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return isDateStr(out) ? out : null;
}

/** 一行文本 → 单元格数组（支持双引号包裹与转义） */
function splitLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuote) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuote = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuote = true;
    } else if (ch === delim) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function parseNumber(raw: string): number | null {
  const s = raw.trim().replace(/,/g, '').replace(/^¥/, '');
  if (!s) return 0;
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export interface ParseResult {
  rows: MetricRow[];
  errors: RowError[];
  totalRows: number;
}

export const MAX_IMPORT_ROWS = 2000;

export function parseMetricsText(text: string): ParseResult {
  const raw = (text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = raw.split('\n').filter((l) => l.trim() !== '');
  if (lines.length === 0) return { rows: [], errors: [{ row: 0, message: '内容为空' }], totalRows: 0 };

  const delim = lines[0].includes('\t') ? '\t' : ',';
  const header = splitLine(lines[0], delim).map(normHeader);

  const idxOf = (aliases: string[]) => header.findIndex((h) => aliases.some((a) => normHeader(a) === h));
  const dateIdx = idxOf(DATE_ALIASES);
  const platIdx = idxOf(PLATFORM_ALIASES);
  if (dateIdx < 0 || platIdx < 0) {
    return {
      rows: [],
      errors: [{ row: 1, message: '表头缺少「日期」或「平台」列（第一行必须是表头）' }],
      totalRows: 0,
    };
  }
  const fieldIdx = new Map<MetricField, number>();
  for (const f of METRIC_FIELDS) {
    // 列名既认中文别名，也认模板导出的「label」原文（如「播放/阅读」「营收(元)」）
    const i = idxOf([f.label, ...f.aliases]);
    if (i >= 0) fieldIdx.set(f.key, i);
  }
  if (fieldIdx.size === 0) {
    return {
      rows: [],
      errors: [{ row: 1, message: '表头里没有任何指标列（曝光/播放/点赞/订单/营收…）' }],
      totalRows: 0,
    };
  }
  const noteIdx = idxOf(NOTE_ALIASES);

  const rows: MetricRow[] = [];
  const errors: RowError[] = [];
  const seen = new Set<string>();
  const dataLines = lines.slice(1);
  const totalRows = dataLines.length;
  if (totalRows > MAX_IMPORT_ROWS) {
    return { rows: [], errors: [{ row: 0, message: `一次最多导入 ${MAX_IMPORT_ROWS} 行，请分批` }], totalRows };
  }

  dataLines.forEach((line, i) => {
    const rowNo = i + 2; // 表头占第 1 行
    const cells = splitLine(line, delim);
    const statDate = normalizeDate(cells[dateIdx] ?? '');
    if (!statDate) {
      errors.push({ row: rowNo, message: `日期「${cells[dateIdx] ?? ''}」无法识别` });
      return;
    }
    const platform = resolvePlatform(cells[platIdx] ?? '');
    if (!platform) {
      errors.push({ row: rowNo, message: `平台「${cells[platIdx] ?? ''}」不是已注册平台` });
      return;
    }
    const key = `${statDate}|${platform}`;
    if (seen.has(key)) {
      errors.push({ row: rowNo, message: `文件内重复：${statDate} ${platformLabel(platform)}` });
      return;
    }

    const row: MetricRow = {
      statDate,
      platform,
      impressions: 0,
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      saves: 0,
      followers: 0,
      leads: 0,
      orders: 0,
      redemptions: 0,
      revenue: 0,
      note: null,
    };
    let ok = true;
    for (const f of METRIC_FIELDS) {
      const ci = fieldIdx.get(f.key);
      if (ci === undefined) continue;
      const n = parseNumber(cells[ci] ?? '');
      if (n === null || n < 0) {
        errors.push({ row: rowNo, message: `${f.label}「${cells[ci] ?? ''}」不是非负数字` });
        ok = false;
        break;
      }
      if (f.key === 'revenue') row.revenue = Math.round(n * 100) / 100;
      else row[f.key] = Math.round(n);
    }
    if (!ok) return;
    if (noteIdx >= 0 && cells[noteIdx]) row.note = cells[noteIdx].slice(0, 200);
    seen.add(key);
    rows.push(row);
  });

  return { rows, errors, totalRows };
}

/** 下载用的 CSV 模板（含示例行） */
export function buildMetricsTemplateCsv(): string {
  const header = ['日期', '平台', ...METRIC_FIELDS.map((f) => f.label), '备注'];
  const sample = [
    ['2026-12-27', '抖音', '12000', '8600', '320', '45', '18', '96', '23', '7', '4', '3', '596', '周末徒步视频'],
    ['2026-12-27', '小红书', '6800', '4200', '210', '32', '9', '140', '11', '5', '2', '1', '398', ''],
  ];
  return [header, ...sample].map((r) => r.join(',')).join('\n');
}
