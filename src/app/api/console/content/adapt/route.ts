import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { getMaster } from '@/lib/console/content-repo';
import { adaptMaster } from '@/lib/console/adapt';
import { getPlatformTemplates } from '@/lib/console/permissions';
import { brandVarsMap } from '@/lib/console/brand-vars';
import { PLATFORMS } from '@/lib/console/platforms';

/**
 * M2-2 平台适配引擎
 *
 *   GET  /api/console/content/adapt?masterId=&platforms=douyin,xiaohongshu
 *        → { outputs: AdaptedOutput[], variables }
 *   POST /api/console/content/adapt  { masterId, platforms?: string[] }
 *
 * 平台上限来自 platform_templates（权限管理页可改），变量来自品牌变量库。
 */
async function run(masterId: string | null, platformsRaw: string[] | null) {
  if (!masterId) return { status: 400 as const, error: '缺少 masterId' };
  const master = await getMaster(masterId);
  if (!master) return { status: 404 as const, error: '母版不存在' };
  const templates = await getPlatformTemplates();
  const vars = await brandVarsMap();
  const all = PLATFORMS.map((p) => p.key);
  const picked = (platformsRaw && platformsRaw.length > 0 ? platformsRaw : all).filter((p) => all.includes(p));
  if (picked.length === 0) return { status: 400 as const, error: '没有合法平台键' };
  const outputs = picked.map((p) => {
    const tpl = templates.find((t) => t.platform === p)!;
    return adaptMaster(master, p, tpl, vars);
  });
  return { status: 200 as const, outputs, variables: Object.keys(vars) };
}

export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const sp = request.nextUrl.searchParams;
    const platforms = sp.get('platforms')?.split(',').map((s) => s.trim()).filter(Boolean) ?? null;
    const res = await run(sp.get('masterId'), platforms);
    if (res.status !== 200) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res);
  } catch (err) {
    console.error('[content/adapt] 适配失败', err);
    return NextResponse.json({ error: '平台适配失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const body = await request.json();
    const res = await run(
      typeof body?.masterId === 'string' ? body.masterId : null,
      Array.isArray(body?.platforms) ? body.platforms.map(String) : null
    );
    if (res.status !== 200) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json(res);
  } catch (err) {
    console.error('[content/adapt] 适配失败', err);
    return NextResponse.json({ error: '平台适配失败' }, { status: 500 });
  }
}
