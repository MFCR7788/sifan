/**
 * M2-8 · 品牌变量库
 *
 * 用法：母版正文 / 钩子 / 平台适配文案里写 {{waterproof}}、{{coupon}}…
 * 拼文与适配时统一替换成库里当前值 —— 改一处（如防水指数换了）全站文案一致，
 * 也满足 GEO 的「事实一致」要求。
 *
 * 存储：brand_variables 表（key 主键）；表不存在或为空时回落到 DEFAULT_VARS。
 */

import { getDb } from 'coze-coding-dev-sdk';
import { asc, eq } from 'drizzle-orm';
import { brandVariables, type BrandVariable } from '@/storage/database/shared/schema';

export const DEFAULT_VARS: BrandVariable[] = [
  { key: 'waterproof', label: '防水指数', value: '10000mm 静水压', category: '产品参数', sort: 10, updatedBy: null, updatedAt: '' },
  { key: 'colors', label: '配色数', value: '4 色（雾灰 / 云白 / 松绿 / 岩黑）', category: '产品参数', sort: 20, updatedBy: null, updatedAt: '' },
  { key: 'coupon', label: '团购券档位', value: '4 档：9.9 体验券 / 39 洗护券 / 199 换新券 / 999 家庭年卡', category: '促销', sort: 30, updatedBy: null, updatedAt: '' },
  { key: 'brand', label: '品牌名', value: '路耐 LUNAI', category: '品牌', sort: 40, updatedBy: null, updatedAt: '' },
  { key: 'brand_desc', label: '品牌一句话', value: '路耐户外 · 轻量山系冲锋衣，通勤与山野同一件', category: '品牌', sort: 50, updatedBy: null, updatedAt: '' },
  { key: 'store', label: '门店地址', value: '杭州市滨江区滨康路 188 号春风集团 6 幢 1 楼路耐', category: '门店', sort: 60, updatedBy: null, updatedAt: '' },
  { key: 'hotline', label: '加盟热线', value: '400-0678-558', category: '门店', sort: 70, updatedBy: null, updatedAt: '' },
  { key: 'sku_prefix', label: 'SKU 前缀', value: 'LN-', category: '产品参数', sort: 80, updatedBy: null, updatedAt: '' },
];

export function validateVarKey(raw: unknown): { ok: true; key: string } | { ok: false; message: string } {
  const key = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!/^[a-z][a-z0-9_]{1,29}$/.test(key)) {
    return { ok: false, message: '变量名需为 2-30 位小写字母/数字/下划线，且以字母开头' };
  }
  return { ok: true, key };
}

export async function listBrandVars(): Promise<BrandVariable[]> {
  try {
    const db = await getDb();
    const rows = await db.select().from(brandVariables).orderBy(asc(brandVariables.sort), asc(brandVariables.key));
    if (rows.length > 0) return rows;
  } catch (err) {
    console.error('[brand-vars] 读取失败，回落默认变量', err);
  }
  return DEFAULT_VARS;
}

export async function brandVarsMap(): Promise<Record<string, string>> {
  const list = await listBrandVars();
  const map: Record<string, string> = {};
  for (const v of list) map[v.key] = v.value;
  return map;
}

export async function saveBrandVar(
  data: { key: string; label?: string; value?: string; category?: string; sort?: number },
  userId: string
): Promise<{ ok: true; item: BrandVariable } | { ok: false; status: number; message: string }> {
  const vk = validateVarKey(data.key);
  if (!vk.ok) return { ok: false, status: 400, message: vk.message };
  const label = String(data.label ?? '').trim();
  const value = String(data.value ?? '').trim();
  if (!label) return { ok: false, status: 400, message: '变量名称必填' };
  if (!value) return { ok: false, status: 400, message: '变量值必填' };
  if (value.length > 500) return { ok: false, status: 400, message: '变量值不超过 500 字' };
  const db = await getDb();
  const [row] = await db
    .insert(brandVariables)
    .values({
      key: vk.key,
      label: label.slice(0, 100),
      value,
      category: (data.category?.trim() || '通用').slice(0, 40),
      sort: Number.isFinite(Number(data.sort)) ? Number(data.sort) : 100,
      updatedBy: userId,
      updatedAt: new Date().toISOString(),
    })
    .onConflictDoUpdate({
      target: brandVariables.key,
      set: {
        label: label.slice(0, 100),
        value,
        category: (data.category?.trim() || '通用').slice(0, 40),
        sort: Number.isFinite(Number(data.sort)) ? Number(data.sort) : 100,
        updatedBy: userId,
        updatedAt: new Date().toISOString(),
      },
    })
    .returning();
  return { ok: true, item: row };
}

export async function deleteBrandVar(key: string) {
  const db = await getDb();
  const [before] = await db.select().from(brandVariables).where(eq(brandVariables.key, key)).limit(1);
  if (!before) return { ok: false as const, status: 404, message: '变量不存在' };
  await db.delete(brandVariables).where(eq(brandVariables.key, key));
  return { ok: true as const, removed: before };
}

/** 替换 {{key}} 占位符；未知变量保留原样（便于发现漏配） */
export function renderVars(text: string, vars: Record<string, string>): string {
  if (!text) return '';
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (m, k: string) =>
    Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : m
  );
}

/** 找出文本里出现但库里没有的变量名（给编辑器提示用） */
export function missingVars(text: string, vars: Record<string, string>): string[] {
  const out = new Set<string>();
  const re = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (!Object.prototype.hasOwnProperty.call(vars, m[1])) out.add(m[1]);
  }
  return Array.from(out);
}

/** 对母版的所有文本字段做变量替换（返回新对象，不改原值） */
export function renderMasterVars<T extends Record<string, unknown>>(m: T, vars: Record<string, string>): T {
  const out: Record<string, unknown> = { ...m };
  const rep = (v: unknown) => (typeof v === 'string' ? renderVars(v, vars) : v);
  for (const k of ['title', 'hook', 'body', 'productSku']) {
    if (k in out) out[k] = rep(out[k]);
  }
  if (Array.isArray(out.scenarios)) out.scenarios = (out.scenarios as string[]).map((s) => rep(s));
  if (Array.isArray(out.brandAnchors)) out.brandAnchors = (out.brandAnchors as string[]).map((s) => rep(s));
  if (Array.isArray(out.keyData)) {
    out.keyData = (out.keyData as { label: string; value: string }[]).map((x) => ({
      label: rep(x.label) as string,
      value: rep(x.value) as string,
    }));
  }
  if (Array.isArray(out.faqs)) {
    out.faqs = (out.faqs as { q: string; a: string }[]).map((f) => ({
      q: rep(f.q) as string,
      a: rep(f.a) as string,
    }));
  }
  return out as T;
}
