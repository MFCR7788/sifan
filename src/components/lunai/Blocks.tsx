'use client';

import type { ReactNode } from 'react';
import Reveal from './Reveal';
import SplitText, { TitleLine } from './SplitText';

/**
 * 叙事页通用顶部 Hero：极简编辑风（白底 + 极小英文标签 + 超大标题）
 */
export function LunaiHero({
  eyebrow,
  title,
  description,
  children,
  compact = false,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <section
      className={`relative bg-white ${
        compact ? 'pb-16 pt-28 md:pb-20 md:pt-36' : 'pb-20 pt-28 md:pb-28 md:pt-40'
      }`}
    >
      <div className="mx-auto max-w-[1440px] px-6 sm:px-10 md:px-12">
        <div className="max-w-4xl">
          {eyebrow && (
            <Reveal>
              <span className="lunai-caps text-[0.62rem] text-mute">{eyebrow}</span>
            </Reveal>
          )}
          <h1 className="lunai-display break-keep mt-6 text-[clamp(2.4rem,6.4vw,4.75rem)] text-snow">
            {typeof title === 'string' ? (
              <SplitText text={title} delay={140} stagger={30} />
            ) : (
              <TitleLine delay={80}>{title}</TitleLine>
            )}
          </h1>
          {description && (
            <Reveal delay={160}>
              <p className="mt-7 max-w-2xl text-base leading-relaxed text-mist md:text-lg md:leading-loose">
                {description}
              </p>
            </Reveal>
          )}
          {children && (
            <Reveal delay={220}>
              <div className="mt-10">{children}</div>
            </Reveal>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * 通用区块容器：统一的间距与最大宽度
 */
export function LunaiSection({
  children,
  className = '',
  tone = 'ink',
  id,
}: {
  children: ReactNode;
  className?: string;
  tone?: 'ink' | 'ink2';
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`relative py-20 md:py-28 ${
        tone === 'ink2' ? 'bg-ink-2' : 'bg-ink'
      } ${className}`}
    >
      <div className="mx-auto max-w-[1400px] px-6 sm:px-10 md:px-16">
        {children}
      </div>
    </section>
  );
}

/**
 * 通用数据卡：编号 + 标题 + 描述，用于清单型内容
 */
export function LunaiFeatureCard({
  index,
  title,
  description,
  points,
  className = '',
}: {
  index?: string;
  title: ReactNode;
  description?: ReactNode;
  points?: string[];
  className?: string;
}) {
  return (
    <Reveal className={className}>
      <article className="lunai-hit group relative h-full rounded-xl border border-black/[0.07] bg-white p-7 transition-all duration-500 hover:border-black/[0.1] md:p-8">
        <span className="absolute inset-x-0 top-0 h-px scale-x-0 bg-gold/70 transition-transform duration-500 group-hover:scale-x-100" />
        {index && (
          <div className="flex items-center gap-2.5 text-xs tracking-[0.32em] text-gold/85">
            {index}
            <span
              className="lunai-hit-arrow text-[0.7rem] tracking-normal text-mute/70"
              aria-hidden="true"
            >
              ↗
            </span>
          </div>
        )}
        <h3 className="lunai-serif lunai-hit-title mt-4 text-lg leading-snug text-snow">
          {title}
        </h3>
        {description && (
          <p className="mt-3 text-sm leading-relaxed text-mist/95">{description}</p>
        )}
        {points && points.length > 0 && (
          <ul className="mt-5 space-y-2 border-t border-black/[0.07] pt-5">
            {points.map((p) => (
              <li key={p} className="flex gap-2.5 text-sm leading-relaxed text-mist/92">
                <span className="mt-[0.6rem] h-px w-2.5 shrink-0 bg-gold/55" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        )}
      </article>
    </Reveal>
  );
}

/**
 * 浅色长文卡片：承载表格、条款、正文说明
 */
export function LunaiLightCard({
  children,
  className = '',
  title,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
}) {
  return (
    <Reveal className={className}>
      <div className="overflow-hidden rounded-xl border border-black/[0.07] bg-white">
        {title && (
          <div className="border-b border-gray-100 px-7 py-5">
            <h3 className="lunai-serif text-lg text-gray-900">{title}</h3>
          </div>
        )}
        <div className="px-7 py-7 text-sm leading-relaxed text-gray-700 md:px-9">
          {children}
        </div>
      </div>
    </Reveal>
  );
}
