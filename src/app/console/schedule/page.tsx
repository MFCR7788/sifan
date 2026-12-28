import Link from 'next/link';
import ScheduleBoard from '@/components/console/ScheduleBoard';
import { requireConsolePage } from '@/lib/console/guard';

/**
 * M1 · 内容排期（服务端守卫）
 *
 * 交付：周视图（7 天 × 9 平台网格）+ 冲突检测 + 周主题 + 一键铺 7 天（周模板）。
 * 数据来自 GET /api/console/content/week；批量铺排走 POST /api/console/content/schedule-batch。
 *
 * 待接：M1-6 内容复用 / M1-7 节假日日历
 */
export default async function ScheduleModulePage() {
  await requireConsolePage('ops', '/console', '/schedule');
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-gray-200 bg-white p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-xl font-semibold text-gray-900">内容排期</h3>
              <span className="lunai-num text-xs text-gray-400">M1</span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[0.65rem] text-emerald-700">
                周视图 + 一键铺排
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600">
              7 天 × 9 平台网格，看这一周每条内容排在哪个平台、什么时间、什么状态；选周模板 + 母版池可一键铺满整周。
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
      <ScheduleBoard />
    </div>
  );
}
