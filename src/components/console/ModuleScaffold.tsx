'use client';

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { roleSatisfies, type UserRole } from '@/lib/roles';
import { getConsoleModule, type ConsoleModule } from '@/lib/console/modules';

/**
 * 模块骨架页
 *
 * 每个模块页第一版都用它渲染：展示该模块的核心功能清单、
 * 依赖关系与实施状态。功能逐个接入后，可以把这个组件换掉，
 * 但页面路由与权限判定不用改。
 */

const PHASE_META: Record<
  ConsoleModule['phase'],
  { label: string; className: string; note: string }
> = {
  skeleton: {
    label: '骨架 · 功能待建',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
    note: '页面与权限已就位，功能按模块逐个接入。',
  },
  active: {
    label: '可用',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    note: '功能已上线。',
  },
  planned: {
    label: '规划中',
    className: 'border-gray-200 bg-gray-50 text-gray-500',
    note: '已登记，尚未开工。',
  },
};

export default function ModuleScaffold({ href }: { href: string }) {
  const module = getConsoleModule(href);
  const { user, isAdmin } = useAuth();

  if (!module) notFound();

  const role = (user?.role ?? null) as UserRole | null;
  const effectiveRole: UserRole | null = isAdmin
    ? 'admin'
    : role ?? (user ? 'member' : null);

  // 前端隐藏 ≠ 权限控制；API 层仍会再校验一次
  if (!roleSatisfies(effectiveRole, module.requiredRole)) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8">
        <h3 className="text-lg font-semibold text-gray-900">权限不足</h3>
        <p className="mt-2 text-sm text-gray-600">
          「{module.name}」需要 {module.requiredRole === 'admin' ? '管理员' : '运营'}及以上角色。
        </p>
        <Link
          href="/console"
          className="mt-6 inline-block rounded-full bg-gray-900 px-6 py-2.5 text-sm font-medium text-white"
        >
          返回中台首页
        </Link>
      </div>
    );
  }

  const phase = PHASE_META[module.phase];

  return (
    <div className="space-y-7">
      {/* 头部 */}
      <section className="rounded-xl border border-gray-200 bg-white p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-2xl">
              {module.icon}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-xl font-semibold text-gray-900">
                  {module.name}
                </h3>
                <span className="lunai-num text-xs text-gray-400">
                  {module.id}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-1 text-[0.65rem] ${phase.className}`}
                >
                  {phase.label}
                </span>
              </div>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600">
                {module.desc}
              </p>
            </div>
          </div>
          <Link
            href="/console"
            className="shrink-0 text-sm text-gray-500 transition-colors hover:text-gray-900"
          >
            ← 返回中台
          </Link>
        </div>

        <p className="mt-5 border-t border-gray-100 pt-4 text-xs text-gray-500">
          {phase.note}
        </p>
      </section>

      {/* 功能清单 */}
      <section className="rounded-xl border border-gray-200 bg-white p-7">
        <h4 className="text-sm font-semibold text-gray-900">核心功能</h4>
        <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {module.features.map((f, i) => (
            <li
              key={f}
              className="flex items-start gap-3 rounded-lg border border-gray-100 bg-gray-50/60 px-4 py-3"
            >
              <span className="lunai-num mt-0.5 text-xs text-gray-400">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="text-sm leading-relaxed text-gray-700">{f}</span>
            </li>
          ))}
        </ul>

        {module.dependsOn && module.dependsOn.length > 0 && (
          <div className="mt-6 border-t border-gray-100 pt-5">
            <h4 className="text-xs font-medium uppercase tracking-wider text-gray-400">
              上游依赖
            </h4>
            <div className="mt-3 flex flex-wrap gap-2">
              {module.dependsOn.map((d) => (
                <span
                  key={d}
                  className="lunai-num rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-600"
                >
                  {d}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
