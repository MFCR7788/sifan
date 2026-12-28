import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { requireOps } from '@/lib/api-auth';

/**
 * 内容中台 · 操作手册截图（鉴权输出）
 *
 *   GET /api/console/manual/shot/:file
 *
 * 背景（2026-12-29）：手册截图是**内部经营界面**（GEO 评分规则 / 词库权重 /
 * 引用率 / 探测模型配置），原先放在 public/console-manual/geo/，由 nginx 无鉴权直出，
 * 仓库又是 public —— 等于把内部经营策略公开。现改为：
 *   - 文件移到 kb/console-manual/geo/（kb/ 不入库，随 next 包随部署脚本上服务器，见 .gitignore）
 *   - 只能经本路由读取，requireOps：未登录 401、非运营 403
 *   - 输出 private no-store：不进任何共享缓存，也不落浏览器磁盘缓存
 *
 * 与手册页（src/app/console/manual/page.tsx，requireConsolePage('ops')）同一道门槛。
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 文件名白名单：只允许 `01-page-overview.png` 这类形态，杜绝目录穿越 */
const SAFE_FILE = /^[0-9a-z][0-9a-z-]{0,60}\.png$/;

function shotDir(): string {
  return path.join(process.cwd(), 'kb', 'console-manual', 'geo');
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ file: string }> }
) {
  // 未登录 → 401；非运营及以上 → 403（与手册页门槛一致；不走模块校验，手册不占 M 编号）
  const guard = await requireOps(request);
  if (!guard.ok) return guard.response;

  const { file } = await params;
  if (!SAFE_FILE.test(file)) {
    return NextResponse.json({ error: '文件不存在' }, { status: 404 });
  }

  try {
    const buf = await fs.readFile(path.join(shotDir(), file));
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Content-Length': String(buf.byteLength),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return NextResponse.json({ error: '截图不存在' }, { status: 404 });
    }
    console.error('[console/manual/shot] 读取失败', err);
    return NextResponse.json({ error: '读取截图失败' }, { status: 500 });
  }
}
