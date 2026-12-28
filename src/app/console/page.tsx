import Link from 'next/link';
import { roleSatisfies } from '@/lib/roles';
import {
  CONSOLE_GROUPS,
  CONSOLE_MODULES,
  type ConsoleModule,
} from '@/lib/console/modules';
import { requireConsolePage } from '@/lib/console/guard';

/**
 * 中台首页 —— 模块总览（服务端）
 *
 * 这一版是骨架：把 v2.0 的 10 个模块全部登记到位、可点击进入，
 * 每个模块页展示该模块的核心功能清单与实施状态。
 * 功能按模块逐个接入，不阻塞彼此。
 *
 * 鉴权在服务端完成（requireConsolePage），菜单再按角色过滤。
 */

const PHASE_META: Record<
  ConsoleModule['phase'],
  { label: string; className: string }
> = {
  skeleton: {
    label: '骨架',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  active: {
    label: '可用',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  planned: {
    label: '规划中',
    className: 'border-gray-200 bg-gray-50 text-gray-500',
  },
};

export default async function ConsoleHome() {
  const viewer = await requireConsolePage('ops');
  const effectiveRole = viewer.isAdmin ? 'admin' : viewer.role;

  const visible = CONSOLE_MODULES.filter((m) =>
    roleSatisfies(effectiveRole, m.requiredRole)
  );

  const skeletonCount = visible.filter((m) => m.phase === 'skeleton').length;
  const activeCount = visible.filter((m) => m.phase === 'active').length;

  return (
    <div className="space-y-8">
      {/* 概览 */}
      <section className="rounded-xl border border-gray-200 bg-white p-7">
        <h3 className="text-lg font-semibold text-gray-900">内容中台</h3>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-600">
          官网与后台共用同一套代码、同一套组件与同一套登录态 —— 中台不是另一个系统，
          是官网的「员工视角」。官网访客看到品牌叙事，登录后的员工在同一份内容上看到
          排期、工坊与效果数据。
        </p>

        <dl className="mt-7 grid grid-cols-2 gap-6 border-t border-gray-100 pt-6 sm:grid-cols-4">
          {[
            { k: '登记模块', v: `${visible.length} 个` },
            { k: '功能可用', v: `${activeCount} 个` },
            { k: '骨架待建', v: `${skeletonCount} 个` },
            { k: '接入平台', v: '9 个' },
          ].map((s) => (
            <div key={s.k}>
              <dt className="text-xs tracking-wide text-gray-500">{s.k}</dt>
              <dd className="lunai-num mt-1.5 text-2xl text-gray-900">{s.v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 模块分组 */}
      {CONSOLE_GROUPS.map((group) => {
        const items = visible.filter((m) => m.group === group);
        if (items.length === 0) return null;
        return (
          <section key={group}>
            <h3 className="text-xs font-medium uppercase tracking-wider text-gray-400">
              {group}
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {items.map((m) => {
                const phase = PHASE_META[m.phase];
                return (
                  <Link
                    key={m.id}
                    href={`/console${m.href}`}
                    className="group flex h-full flex-col rounded-xl border border-gray-200 bg-white p-6 transition-all hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-xl">
                        {m.icon}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[0.65rem] ${phase.className}`}
                        >
                          {phase.label}
                        </span>
                        <span className="lunai-num text-[0.65rem] text-gray-400">
                          {m.id}
                        </span>
                      </div>
                    </div>

                    <h4 className="mt-4 text-base font-semibold text-gray-900 group-hover:text-gray-700">
                      {m.name}
                    </h4>
                    <p className="mt-2 text-sm leading-relaxed text-gray-600">
                      {m.desc}
                    </p>

                    <ul className="mt-4 space-y-1.5 border-t border-gray-100 pt-4">
                      {m.features.slice(0, 3).map((f) => (
                        <li
                          key={f}
                          className="flex gap-2 text-xs leading-relaxed text-gray-500"
                        >
                          <span className="mt-[0.45rem] h-px w-2 shrink-0 bg-gray-300" />
                          <span>{f}</span>
                        </li>
                      ))}
                      {m.features.length > 3 && (
                        <li className="pl-4 text-xs text-gray-400">
                          另有 {m.features.length - 3} 项
                        </li>
                      )}
                    </ul>

                    {m.dependsOn && m.dependsOn.length > 0 && (
                      <p className="mt-4 text-[0.68rem] text-gray-400">
                        依赖 {m.dependsOn.join('、')}
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
