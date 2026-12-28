import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import { validateAccount } from '@/lib/console/publish';
import { listAccounts, createAccount } from '@/lib/console/publish-repo';

/**
 * M4 发布闸门 · 平台账号（只存账号 ID + 后台 URL，不存密码）
 *
 *   GET  /api/console/content/accounts?platform=
 *   POST /api/console/content/accounts  { platform, label, accountId?, publishUrl?, isDefault?, note? }
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  try {
    const platform = request.nextUrl.searchParams.get('platform') ?? undefined;
    const accounts = await listAccounts(platform);
    return NextResponse.json({ accounts });
  } catch (err) {
    console.error('[content/accounts] 查询失败', err);
    return NextResponse.json({ error: '查询平台账号失败' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: '请求体必须是 JSON' }, { status: 400 });
  }

  const parsed = validateAccount(raw, { partial: false });
  if (!parsed.ok) return NextResponse.json({ error: parsed.message }, { status: 400 });

  try {
    const account = await createAccount(parsed.data, guard.user.id);
    return NextResponse.json({ account }, { status: 201 });
  } catch (err) {
    console.error('[content/accounts] 创建失败', err);
    return NextResponse.json({ error: '创建平台账号失败' }, { status: 500 });
  }
}
