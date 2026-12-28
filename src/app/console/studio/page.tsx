import Link from 'next/link';
import StudioBoard from '@/components/console/StudioBoard';
import { requireConsolePage } from '@/lib/console/guard';

/**
 * M2 · 内容工坊（服务端守卫）
 *
 * 这一版交付：母版结构化编辑 → GEO 8 项巡检 → 一次铺到 N 个平台。
 * 写入接口 /api/console/content/masters*、/api/console/content/entries*。
 *
 * 待接：M2-2 平台适配引擎（按平台规格改写）/ M2-4 AI 生成初稿 / M2-7 素材拖拽
 */
export default async function StudioModulePage() {
  await requireConsolePage('ops', '/console', '/studio');
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-gray-200 bg-white p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-xl font-semibold text-gray-900">内容工坊</h3>
              <span className="lunai-num text-xs text-gray-400">M2</span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[0.65rem] text-emerald-700">
                母版编辑可用
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600">
              写一份母版，实时看 GEO 8 项得分，再一次铺到 9 个平台。
            </p>
          </div>
          <Link
            href="/console"
            className="shrink-0 text-sm text-gray-500 transition-colors hover:text-gray-900"
          >
            ← 返回中台
          </Link>
        </div>
      </section>
      <StudioBoard />
    </div>
  );
}
