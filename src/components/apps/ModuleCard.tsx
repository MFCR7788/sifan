'use client';

import {
  APP_STATUS_META,
  APP_ROLE_META,
  type AppModule,
} from '@/lib/apps/types';

/**
 * 应用卡片的公共渲染
 *
 * 两个地方共用：
 *   /content  品牌内容聚合页（公开，游客可见）—— 只渲染 layer: 'brand' 的模块
 *   /apps     工作台（登录后）—— 渲染 layer: 'workbench' 的模块
 *
 * 抽出来是为了让两处的卡片样式、状态徽标、访问门槛标记保持一致，
 * 避免各写一套之后视觉漂移。
 */

/** 访问门槛标记（卡片上直接标注，用户不用猜） */
export function RoleBadge({ role }: { role: AppModule['requiredRole'] }) {
  const meta = APP_ROLE_META[role];
  if (role === 'public') return null;
  return (
    <span
      className={`shrink-0 rounded-full border px-2.5 py-1 text-[0.62rem] tracking-[0.14em] ${
        role === 'admin'
          ? 'border-black/[0.09] bg-black/[0.04] text-mist/85'
          : role === 'ops'
            ? 'border-black/[0.09] bg-black/[0.04] text-mist/85'
            : 'border-gold/30 bg-gold/[0.07] text-gold-dim'
      }`}
      title={meta.hint}
    >
      {meta.label}
    </span>
  );
}

export function ModuleCard({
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

/** 分组标题行 */
export function GroupHead({ title, count }: { title: string; count?: number }) {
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
