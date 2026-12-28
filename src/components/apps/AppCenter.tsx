'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { APP_MODULES } from '@/lib/apps/registry';
import { classifyModules, splitByLayer } from '@/lib/apps/guard';
import { APP_CATEGORY_ORDER, type AppCategory } from '@/lib/apps/types';
import { groupByCategory } from '@/lib/apps/registry';
import Reveal from '@/components/lunai/Reveal';
import { GroupHead, ModuleCard } from './ModuleCard';

/**
 * 工作台 —— 登录后的公司应用层
 *
 * 2026-12-28 两次收口：
 *   一次：5 类 → 3 类（经营 / 营销工具 / 系统），按角色过滤
 *   二次：品牌内容（资源中心 / 商学院 / 应用配置器 / 数字化方案）整体
 *         搬到公开页 /content —— 那 4 项是访客可看的内容，不是工作台模块。
 *         这里只留登录后的经营 / 营销工具 / 系统模块。
 *
 * 游客不渲染任何模块名：服务端渲染时登录态未知，统一只给骨架，
 * 水合后未登录者看到登录引导，已登录者看到自己名下的模块。
 */

/** 登录态解析中的占位骨架 */
function WorkbenchSkeleton() {
  return (
    <div
      aria-hidden
      className="mt-8 animate-pulse rounded-xl border border-black/[0.07] bg-black/[0.02] p-8"
    >
      <div className="h-5 w-40 rounded bg-black/[0.06]" />
      <div className="mt-4 h-4 w-2/3 rounded bg-black/[0.04]" />
      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-44 rounded-xl border border-black/[0.05] bg-white/60" />
        ))}
      </div>
    </div>
  );
}

/** 游客视图：整页登录引导 */
function LoginGate() {
  return (
    <Reveal>
      <div className="rounded-xl border border-black/[0.09] bg-gold/[0.05] px-8 py-14 text-center">
        <p className="lunai-serif text-2xl text-snow">工作台需登录后进入</p>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-mist/85">
          经营模块与营销工具按账号角色开放，登录后自动解锁你名下的全部应用。
          品牌内容（资源中心、商学院、应用配置器、数字化方案）无需登录，可在
          <Link
            href="/content"
            className="mx-1 text-gold-dim underline decoration-gold/40 underline-offset-4 transition-colors hover:text-gold"
          >
            品牌内容
          </Link>
          查看。
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/login?next=/apps"
            className="rounded-full bg-snow px-7 py-3 text-sm font-semibold text-white transition-shadow hover:shadow-[0_0_30px_-8px_rgba(200,169,106,0.6)]"
          >
            系统登录
          </Link>
          <Link
            href="/register"
            className="rounded-full border border-black/[0.1] px-7 py-3 text-sm font-medium text-snow transition-colors hover:border-black/40"
          >
            注册账号
          </Link>
        </div>
      </div>
    </Reveal>
  );
}

export default function AppCenter() {
  const { user, isLoading } = useAuth();
  const [category, setCategory] = useState<string>('全部');

  const viewer = useMemo(
    () => ({
      isAuthenticated: !!user,
      isAdmin: !!user?.isAdmin,
      role: (user as { role?: 'admin' | 'ops' | 'member' } | null)?.role ?? null,
    }),
    [user]
  );

  /**
   * 工作台模块：排除 app-center 自身 —— 不在这里列一个指向本页的卡片。
   */
  const { accessible, needLogin, needAdmin } = useMemo(
    () =>
      classifyModules(
        splitByLayer(APP_MODULES).workbench.filter((m) => m.id !== 'app-center'),
        viewer
      ),
    [viewer]
  );

  const groups = useMemo(
    () =>
      groupByCategory(accessible).sort(
        (a, b) =>
          APP_CATEGORY_ORDER.indexOf(a.category as AppCategory) -
          APP_CATEGORY_ORDER.indexOf(b.category as AppCategory)
      ),
    [accessible]
  );

  const categories = ['全部', ...APP_CATEGORY_ORDER] as string[];
  const lockedCount = needLogin.length + needAdmin.length;

  return (
    <div>
      {isLoading ? (
        <WorkbenchSkeleton />
      ) : !user ? (
        <LoginGate />
      ) : (
        <>
          {/* 分类筛选 */}
          <div className="flex flex-wrap items-center gap-2">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-full border px-4 py-2 text-xs tracking-[0.16em] transition-all duration-300 ${
                  category === c
                    ? 'border-black/22 bg-gold/[0.12] text-gold-dim'
                    : 'border-black/[0.07] text-mist/85 hover:border-black/20 hover:text-mist/85'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          {/* 分类分组 */}
          <div className="mt-12 space-y-14">
            {groups
              .filter((g) => category === '全部' || g.category === category)
              .map((group) => (
                <Reveal key={group.category}>
                  <GroupHead title={group.category} count={group.items.length} />
                  <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {group.items.map((m) => (
                      <ModuleCard key={m.id} module={m} locked={false} />
                    ))}
                  </div>
                </Reveal>
              ))}
          </div>

          {/* 权限未覆盖的模块：登录用户才需要知道「还有哪些被挡着」 */}
          {category === '全部' && lockedCount > 0 && (
            <Reveal delay={160}>
              <div className="mt-16">
                <GroupHead title="需授权" count={lockedCount} />
                <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {[
                    ...needAdmin.map((m) => ({ m, hint: '需管理员权限' })),
                    ...needLogin.map((m) => ({ m, hint: '需登录后访问' })),
                  ].map(({ m, hint }) => (
                    <ModuleCard key={m.id} module={m} locked lockHint={hint} />
                  ))}
                </div>
              </div>
            </Reveal>
          )}
        </>
      )}
    </div>
  );
}
