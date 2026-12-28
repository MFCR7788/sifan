import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { readFile, stat } from 'fs/promises';
import { join } from 'path';
import bundledPricing from './pricing-data.json';

/**
 * 报价单接口（静态 xlsx → JSON）
 *
 * 过去每次请求都 readFile + XLSX.read 解析（纯 CPU，并发时叠加）；
 * 改为模块级 memo：按文件 mtime 失效（换表后下次请求自动重新解析），
 * 并加 public 缓存头（5 分钟 + SWR 10 分钟）。
 *
 * 兜底：线上只部署 .next/kb，不带 assets/（xlsx 不在服务器上），
 *       文件不存在时退回构建期快照 pricing-data.json（由 xlsx 生成，内容一致）。
 *       换报价单：改 assets/新零售产品报价单.xlsx 后重新生成 pricing-data.json。
 */

const PRICING_FILE = join(process.cwd(), 'assets', '新零售产品报价单.xlsx');
const CACHE_HEADER = 'public, s-maxage=300, stale-while-revalidate=600';
const BUNDLED_PRICING = bundledPricing as Record<string, string | number>[];

let memo: { mtimeMs: number; data: Record<string, string | number>[] } | null = null;

async function loadPricing(): Promise<Record<string, string | number>[]> {
  let mtimeMs: number;
  try {
    ({ mtimeMs } = await stat(PRICING_FILE));
  } catch {
    // 服务器上没有 assets/：用构建期快照
    return BUNDLED_PRICING;
  }
  if (memo && memo.mtimeMs === mtimeMs) return memo.data;

  const buffer = await readFile(PRICING_FILE);
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(worksheet) as Record<string, string | number>[];

  // 更新特定功能的价格
  data.forEach((item: Record<string, string | number>) => {
    if (item['功能名称'] === '区域合伙人（新）') {
      item['价格/月'] = 500; // 6000 / 12 = 500
    }
    if (item['功能名称'] === '多平台抓单') {
      item['价格/月'] = 8000; // 96000 / 12 = 8000
    }
  });

  memo = { mtimeMs, data };
  return data;
}

export async function GET() {
  try {
    const data = await loadPricing();
    return NextResponse.json(
      { success: true, data },
      { headers: { 'Cache-Control': CACHE_HEADER } }
    );
  } catch (error) {
    console.error('Error parsing Excel:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to parse pricing data' },
      { status: 500 }
    );
  }
}
