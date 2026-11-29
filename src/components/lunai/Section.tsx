'use client';

import type { ReactNode } from 'react';
import Reveal from './Reveal';
import SplitText, { TitleLine } from './SplitText';

/**
 * 区块标题：极小英文标签 + 超大无衬线中文标题 + 右侧序号指示
 * 与 Hero 保持同一套标题节奏，是全站「高端感」的主要来源。
 */
export default function SectionHeading({
  index,
  eyebrow,
  title,
  description,
  align = 'left',
}: {
  index?: string;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: 'left' | 'center';
}) {
  const centered = align === 'center';
  return (
    <div className={`${centered ? 'text-center' : ''} scroll-mt-28`}>
      {/* 标签行 + 右侧序号 */}
      <Reveal>
        <div
          className={`flex items-start justify-between gap-8 ${
            centered ? 'max-w-4xl mx-auto' : ''
          }`}
        >
          <div className="flex items-center gap-4">
            {eyebrow && (
              <span className="lunai-caps text-[0.62rem] text-mute">{eyebrow}</span>
            )}
          </div>
          {index && (
            <div className="flex shrink-0 items-start gap-3">
              <span className="lunai-num text-[clamp(1.5rem,2.6vw,2.25rem)] font-light leading-none text-snow/75">
                {index}
              </span>
              <span className="lunai-arrow-down mt-0.5 text-[1.25rem] leading-none text-snow/45">
                ↘
              </span>
            </div>
          )}
        </div>
      </Reveal>

      {/* 标题单独出场：纯文本走逐字，含复合结构走整块遮罩上移 */}
      <h2
        className={`lunai-display break-keep mt-6 text-[clamp(2.1rem,5.2vw,4.25rem)] text-snow ${
          centered ? 'mx-auto max-w-4xl' : 'max-w-4xl'
        }`}
      >
        {typeof title === 'string' ? (
          <SplitText text={title} delay={120} stagger={34} />
        ) : (
          <TitleLine delay={60}>{title}</TitleLine>
        )}
      </h2>

      {description && (
        <Reveal delay={160}>
          <p
            className={`mt-6 text-base leading-relaxed text-mist md:text-lg md:leading-loose ${
              centered ? 'mx-auto max-w-2xl' : 'max-w-2xl'
            }`}
          >
            {description}
          </p>
        </Reveal>
      )}
    </div>
  );
}
