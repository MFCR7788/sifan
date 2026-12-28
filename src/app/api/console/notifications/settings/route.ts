import { NextRequest, NextResponse } from 'next/server';
import { requireOps } from '@/lib/api-auth';
import {
  getFeishuStatus,
  saveFeishuConfig,
  getFeishuConfig,
} from '@/lib/console/notifications-repo';

/**
 * M9 通知中心 · 飞书机器人 webhook 配置
 *
 *   GET    /api/console/notifications/settings   → { configured, webhookMasked, hasSecret }
 *   PUT    /api/console/notifications/settings   { webhookUrl, secret? }
 *   DELETE /api/console/notifications/settings   清除配置
 *
 * 安全：GET 只返回打码地址；secret 只写不读。
 */
export async function GET(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const feishu = await getFeishuStatus();
    return NextResponse.json(feishu);
  } catch (err) {
    console.error('[notifications/settings] 查询失败', err);
    return NextResponse.json({ error: '查询配置失败' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: '请求体必须是 JSON' }, { status: 400 });
  }
  const body = (raw && typeof raw === 'object' ? raw : {}) as { webhookUrl?: unknown; secret?: unknown };

  const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
  if (!/^https:\/\/open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\//.test(webhookUrl)) {
    return NextResponse.json(
      { error: 'webhook 须为飞书自定义机器人地址（https://open.feishu.cn/open-apis/bot/v2/hook/…）' },
      { status: 400 }
    );
  }
  if (webhookUrl.length > 500) {
    return NextResponse.json({ error: 'webhook 地址过长' }, { status: 400 });
  }
  const secret = typeof body.secret === 'string' && body.secret.trim() ? body.secret.trim().slice(0, 200) : undefined;

  try {
    await saveFeishuConfig({ webhookUrl, secret }, guard.user.id);
    const feishu = await getFeishuStatus();
    return NextResponse.json({ ok: true, feishu });
  } catch (err) {
    console.error('[notifications/settings] 保存失败', err);
    return NextResponse.json({ error: '保存配置失败' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;
  try {
    const existing = await getFeishuConfig();
    if (existing) await saveFeishuConfig(null, guard.user.id);
    const feishu = await getFeishuStatus();
    return NextResponse.json({ ok: true, feishu });
  } catch (err) {
    console.error('[notifications/settings] 清除失败', err);
    return NextResponse.json({ error: '清除配置失败' }, { status: 500 });
  }
}
