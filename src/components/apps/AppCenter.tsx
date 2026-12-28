'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { APP_MODULES } from '@/lib/apps/registry';
import { classifyModules, splitByLayer } from '@/lib/apps/guard';
import {
  APP_STATUS_META,
  APP_CATEGORY_ORDER,
  APP_LAYER_META,
  APP_ROLE_META,
  type AppModule,
  type AppCategory,
} from '@/lib/apps/types';
import { groupByCategory } from '@/lib/apps/registry';
import Reveal from '@/components/lunai/Reveal';

/**
 * 应用中心 —— 公司应用层的统一入口
 *
 * 两层结构（2026-12-28 重组）：
 *   L1 品牌层  —— 游客可见，品牌资料/课程/自助配置，不分类，整层一组
 *   L2 工作台  —— 登录后可见，按「经营 / 营销工具 / 系统」三类分组
 *
 * 游客不再看到 17 张灰色「需授权」卡片 —— 工作台整体收进登录态之后，
 * 只留一句可点的引导。品牌站回归纯品牌。
 */

/** 访问门槛标记（卡片上直接标注，用户不用猜） */
function RoleBadge({ role }: { role: AppModule['requiredRole'] }) {
  const meta = APP_ROLE_META[role];
  if (role === 'public') return null;
  return (
    <span
      className={`shrink-0 rounded-full border px-2.5 py-1 text-[0.62rem] tracking-[0.14em] ${
        role === 'admin'
          ? 'border-black/[0.09] bg-black/[0.04] text-mist/85'
          : 'border-gold/30 bg-gold/[0.07] text-gold-dim'
      }`}
      title={meta.hint}
    >
      {meta.label}
    </span>
  );
}

function ModuleCard({
  module,
  locked,
  lockHint,
}: {
  module: AppModule;
  locked: boolean;
  lockHint?: string;
}) {
  const status = APP_STATUS_META[module.status];

  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border text-xl transition-colors duration-500 ${
            locked
              ? 'border-black/[0.07] bg-black/[0.04] text-mist/75'
              : 'border-black/[0.09] bg-gold/[0.07] text-gold-dim'
          }`}
        >
          {module.icon}
        </span>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <RoleBadge role={module.requiredRole} />
          <span
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[0.62rem] tracking-[0.14em] ${status.className}`}
          >
            {status.label}
          </span>
        </div>
      </div>

      <h3
        className={`lunai-serif mt-5 text-lg leading-snug transition-colors duration-300 ${
          locked ? 'text-mist/82' : 'text-snow group-hover:text-gold-light'
        }`}
      >
        {module.name}
      </h3>

      <p
        className={`mt-2.5 text-sm leading-relaxed ${
          locked ? 'text-mist/75' : 'text-mist/75'
        }`}
      >
        {module.shortDesc}
      </p>

      {module.tags && module.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {module.tags.map((t) => (
            <span
              key={t}
              className={`rounded-md border px-2 py-0.5 text-[0.68rem] ${
                locked
                  ? 'border-black/8 text-mist/75'
                  : 'border-black/[0.07] text-mist/85'
              }`}
            >
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-5 flex items-center justify-between border-t border-black/[0.08] pt-4">
        <span className="lunai-num text-[0.68rem] tracking-wide text-mist/75">
          {module.version ? `v${module.version}` : module.category ?? '品牌内容'}
        </span>
        <span
          className={`text-xs tracking-wide transition-colors duration-300 ${
            locked ? 'text-mist/75' : 'text-gold/90 group-hover:text-gold-dim'
          }`}
        >
          {locked ? lockHint || '需授权' : '进入 →'}
        </span>
      </div>
    </>
  );

  if (locked) {
    return (
      <div className="group relative h-full rounded-xl border border-black/[0.07] bg-ink-3/20 p-7">
        {inner}
      </div>
    );
  }

  return (
    <a
      href={module.href}
      target={module.external ? '_blank' : undefined}
      rel={module.external ? 'noreferrer' : undefined}
      className="group relative block h-full rounded-xl border border-black/[0.07] bg-white p-7 transition-all duration-500 hover:-translate-y-1 hover:border-black/[0.1] hover:bg-white"
    >
      <span className="absolute inset-x-0 top-0 h-px scale-x-0 bg-gold/70 transition-transform duration-500 group-hover:scale-x-100" />
      {inner}
    </a>
  );
}

/**
 * 登录态解析中的占位骨架
 *
 * 不能在这里直接渲染工作台列表：服务端渲染时还不知道登录态，
 * 若按「未登录」渲染，已登录用户会先看到一屏登录引导；
 * 若按「已登录」渲染，游客的 HTML 里就会泄漏整份模块清单，
 * 且水合后闪一下才收起来。所以解析期间只给骨架。
 */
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

/** 分组标题行 */
function GroupHead({ title, count }: { title: string; count?: number }) {
  return (
    <div className="flex items-center gap-4">
      <h2 className="lunai-serif text-xl text-snow">{title}</h2>
      {typeof count === 'number' && (
        <span className="lunai-num text-xs text-mist/75">{count}</span>
      )}
      <span className="h-px flex-1 bg-black/[0.035]" />
    </div>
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

  /** L1 品牌层：始终展示，不分类 */
  const brandModules = useMemo(() => splitByLayer(APP_MODULES).brand, []);

  /**
   * L2 工作台层：登录后才展示。
   * 排除 app-center 自身 —— 不在这里列一个指向本页的卡片。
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
      {/* ───────── L1 品牌层 ───────── */}
      <Reveal>
        <GroupHead title={APP_LAYER_META.brand.title} count={brandModules.length} />
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-mist/85">
          {APP_LAYER_META.brand.subtitle}
        </p>
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {brandModules.map((m) => (
            <ModuleCard key={m.id} module={m} locked={false} />
          ))}
        </div>
      </Reveal>

      {/* ───────── L2 工作台层 ───────── */}
      <div className="mt-16 border-t border-black/[0.06] pt-14">
        <Reveal>
          <GroupHead
            title={APP_LAYER_META.workbench.title}
            count={isLoading ? undefined : accessible.length}
          />
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-mist/85">
            {APP_LAYER_META.workbench.subtitle}
          </p>
        </Reveal>

        {isLoading ? (
          <WorkbenchSkeleton />
        ) : !user ? (
          /* 未登录：不收灰卡片，只给一个明确入口 */
          <Reveal delay={80}>
            <div className="mt-8 flex flex-col items-start gap-5 rounded-xl border border-black/[0.09] bg-gold/[0.05] p-8 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="lunai-serif text-lg text-snow">
                  工作台需登录后进入
                </p>
                <p className="mt-2 text-sm leading-relaxed text-mist/85">
                  经营模块与营销工具按账号角色开放，登录后自动解锁你名下的全部应用。
                </p>
              </div>
              <Link
                href="/login?next=/apps"
                className="shrink-0 rounded-full bg-snow px-7 py-3 text-sm font-semibold text-white transition-shadow hover:shadow-[0_0_30px_-8px_rgba(200,169,106,0.6)]"
              >
                系统登录
              </Link>
            </div>
          </Reveal>
        ) : (
          <>
            {/* 分类筛选 */}
            <div className="mt-8 flex flex-wrap gap-2">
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
    </div>
  );
}
