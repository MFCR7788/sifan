'use client';

import { useEffect, useRef, useState } from 'react';
import BrandMark from './BrandMark';
import { markReady } from './motion';

/**
 * 开场加载遮罩
 *
 * 复刻 nggaigc 的入场仪式：全屏墨蓝底 → 中央品牌标识 → 左下角超大滚动数字 → 底部金色进度线，
 * 加载完成后遮罩整体上移淡出，露出页面。
 *
 * 数字用「滚轮」方式呈现：每位是一列 0-9，通过 translateY 定位到目标数字，
 * 配合 0.45s 缓动过渡，看起来像机械计数器在转。
 *
 * 进度取真实加载状态（readyState + window.load），最短展示 300ms：
 * 仅作为一次轻量过渡，不再「卡住」首屏（首屏动画放行提前到挂载时，
 * LCP 不再等遮罩退场）。
 *
 * 只在一次「整页加载」里播放：模块级标记保证站内切页回来不会重放。
 */
const MIN_SHOW = 300;

let hasPlayed = false;

function Digit({ value }: { value: number }) {
  const n = Math.max(0, Math.min(9, value));
  return (
    <span className="lunai-digit" aria-hidden="true">
      <span style={{ transform: `translateY(calc(var(--dh) * -${n}))` }}>
        {'0123456789'}
      </span>
    </span>
  );
}

export default function Preloader() {
  const [skip] = useState(() => hasPlayed);
  const [pct, setPct] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  const [reduce, setReduce] = useState(false);
  const startRef = useRef<number>(0);
  const loadedRef = useRef(false);
  const pctRef = useRef(0);

  useEffect(() => {
    if (skip) return;
    hasPlayed = true;
    // 挂载即放行首屏动画：遮罩只是视觉过渡，内容（LCP 元素）不再等待遮罩退场
    markReady();
  }, [skip]);

  // 真实加载进度：readyState 决定起点，window.load 触发收尾
  useEffect(() => {
    if (skip) return;
    startRef.current = performance.now();
    loadedRef.current = document.readyState === 'complete';
    setReduce(window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const onLoad = () => {
      loadedRef.current = true;
    };
    window.addEventListener('load', onLoad);
    return () => window.removeEventListener('load', onLoad);
  }, [skip]);

  // 进度推进 + 数字缓动
  useEffect(() => {
    if (skip) return;
    let raf = 0;
    const tick = (now: number) => {
      const elapsed = now - startRef.current;
      const current = pctRef.current;
      // 未加载完时缓慢爬到 88%，已加载完直接冲顶
      const ceiling = loadedRef.current ? 100 : 88;
      const next = Math.min(
        ceiling,
        current + Math.max(0.9, (ceiling - current) * 0.045)
      );
      pctRef.current = next;
      setPct(next);

      const enoughTime = elapsed >= MIN_SHOW;
      if ((loadedRef.current && enoughTime) || (next >= 99.5 && enoughTime)) {
        pctRef.current = 100;
        setPct(100);
        setLeaving(true);
        // 首屏动画已在挂载时放行（见上），此处只做退场
        window.setTimeout(() => setGone(true), 900);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [skip]);

  // 遮罩期间锁滚动（开始退场即放行，不必等到遮罩完全消失）
  useEffect(() => {
    if (skip || leaving) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [skip, leaving]);

  if (skip || gone) return null;

  const rounded = Math.floor(pct);
  const hundreds = Math.floor(rounded / 100);
  const tens = Math.floor((rounded % 100) / 10);
  const ones = rounded % 10;

  return (
    <div
      className="lunai-veil"
      style={{
        opacity: leaving ? 0 : 1,
        transform: leaving ? 'translateY(-2.5%)' : 'translateY(0)',
        transition: reduce
          ? 'none'
          : 'opacity 0.9s cubic-bezier(0.4,0,0.1,1), transform 0.9s cubic-bezier(0.4,0,0.1,1)',
        pointerEvents: leaving ? 'none' : 'auto',
      }}
      role="status"
      aria-label="页面载入中"
    >
      {/* 中央品牌标识 */}
      <div className="absolute inset-0 flex items-center justify-center">
        <BrandMark size="xl" variant="gold" href={null} />
      </div>

      {/* 左上角极小标签 */}
      <div className="absolute left-6 top-6 sm:left-10 sm:top-8">
        <span className="lunai-caps text-[0.6rem] text-white/45">
          LUNAI · Loading
        </span>
      </div>

      {/* 左下角超大滚动数字 */}
      <div
        className="absolute bottom-5 left-6 sm:bottom-8 sm:left-10"
        style={{ '--dh': '1.02em' } as React.CSSProperties}
      >
        <div
          className="lunai-num flex items-end text-[clamp(5rem,17vw,15rem)] font-light leading-[0.86]"
          style={{ color: '#c8a96a' }}
        >
          <Digit value={hundreds} />
          <Digit value={tens} />
          <Digit value={ones} />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <span className="lunai-caps text-[0.6rem] text-white/40">Percent</span>
          <span className="h-px w-16 bg-white/20" />
        </div>
      </div>

      {/* 底部金色进度线 */}
      <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
        <div
          className="h-full origin-left"
          style={{
            transform: `scaleX(${pct / 100})`,
            transition: 'transform 0.4s cubic-bezier(0.4,0,0.1,1)',
            background: 'linear-gradient(90deg, #8a7442, #c8a96a)',
          }}
        />
      </div>
    </div>
  );
}
