'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { onReady } from './motion';

/**
 * 逐字符入场
 *
 * 复刻 nggaigc 首页大标题的 entry-char 手法：
 * 每个字符作为 inline-block 独立入场 —— 从下方带轻微反向旋转上移归位，
 * 按 index 递增延迟，形成「一列字被逐个放上去」的节奏。
 *
 * 英文按字母拆、中文按字拆，混排同样成立。
 * 空格保留宽度（lunai-char--space），避免词间距被吃掉。
 *
 * 双闸门：既要在视口内，也要在开场遮罩放行后（waitForReady），
 * 否则首屏动画会在遮罩背后空放一遍。
 */
export default function SplitText({
  text,
  as: Tag = 'span',
  className = '',
  delay = 0,
  stagger = 26,
  waitForReady = false,
  style,
}: {
  text: string;
  as?: 'span' | 'h1' | 'h2' | 'h3' | 'p' | 'div';
  className?: string;
  /** 起始延迟（ms） */
  delay?: number;
  /** 字符间隔（ms） */
  stagger?: number;
  /** 是否等开场遮罩放行后再起势 */
  waitForReady?: boolean;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);
  const [ready, setReady] = useState(!waitForReady);

  useEffect(() => {
    if (!waitForReady) return;
    return onReady(() => setReady(true));
  }, [waitForReady]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const play = inView && ready;
  const chars = Array.from(text);

  return (
    <Tag
      ref={ref as never}
      className={className}
      style={style}
      aria-label={text}
    >
      {chars.map((c, i) => (
        <span
          key={`${c}-${i}`}
          aria-hidden="true"
          className={`lunai-char${c === ' ' ? ' lunai-char--space' : ''}${
            play ? ' lunai-char--in' : ''
          }`}
          style={{ animationDelay: `${delay + i * stagger}ms` }}
        >
          {c === ' ' ? '\u00A0' : c}
        </span>
      ))}
    </Tag>
  );
}

/**
 * 逐行入场：把标题按换行符拆成多行，每行整体上移。
 * 用于长中文标题 —— 逐字太碎，逐行更有版面感。
 */
export function SplitLines({
  lines,
  as: Tag = 'span',
  className = '',
  delay = 0,
  stagger = 90,
}: {
  lines: React.ReactNode[];
  as?: 'span' | 'h1' | 'h2' | 'h3' | 'p' | 'div';
  className?: string;
  delay?: number;
  stagger?: number;
}) {
  return (
    <Tag className={className}>
      {lines.map((line, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="lunai-char lunai-char--line lunai-char--in"
          style={{ animationDelay: `${delay + i * stagger}ms` }}
        >
          {line}
        </span>
      ))}
    </Tag>
  );
}
