'use client';

import { useEffect } from 'react';

/**
 * 阻尼平滑滚动 + 顶部滚动进度条
 *
 * 复刻 nggaigc 的滚动手感：接管 wheel，把滚动量累积到目标值，
 * 再用 lerp 阻尼逼近 —— 页面永远追着手指走，停手后有短暂的惯性滑行。
 * 这和原生滚动的「立刻到位」是两种质感，编辑式大版面尤其吃这个。
 *
 * 工程约束（都是为了不弄坏现有功能）：
 *  - 只在「精确指针 + 支持 hover」的桌面端接管；触屏走原生惯性
 *  - prefers-reduced-motion 时完全关闭
 *  - 键盘滚动、拖动滚动条、浏览器前进后退的锚点定位都会被实时同步回来
 *  - 锚点点击改为在同一套阻尼引擎里定位，避免两套滚动打架
 */
export default function SmoothScroll() {
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (reduce || !fine) return;

    const root = document.documentElement;
    const prevScrollBehavior = root.style.scrollBehavior;
    // 交给我们自己的引擎，避免 CSS smooth 与 lerp 互相拖拽
    root.style.scrollBehavior = 'auto';

    let target = window.scrollY;
    let current = target;
    let max = 0;
    let raf = 0;

    const measure = () => {
      max = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      target = Math.min(target, max);
    };

    /** 目标是否落在自带滚动的容器里（弹窗、长列表）——这类区域交还原生滚动 */
    const insideScrollable = (el: HTMLElement | null): boolean => {
      let node: HTMLElement | null = el;
      while (node && node !== document.body) {
        const style = window.getComputedStyle(node);
        const overflowY = style.overflowY;
        if (
          (overflowY === 'auto' || overflowY === 'scroll') &&
          node.scrollHeight > node.clientHeight + 1
        ) {
          return true;
        }
        node = node.parentElement;
      }
      return false;
    };

    const onWheel = (e: WheelEvent) => {
      // 保留浏览器缩放（Ctrl/⌘ + 滚轮）与输入法组合
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      // 落在可编辑区域或自带滚动的容器里 → 不接管
      if (t && t.closest('textarea, select, [contenteditable="true"]')) return;
      if (insideScrollable(t)) return;

      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      // 单次上限 420px：既跟手（触控板小步幅），又不至于一次甩飞大半屏
      const delta = Math.max(-420, Math.min(420, e.deltaY * unit));
      target = Math.min(Math.max(target + delta, 0), max);
    };

    const onScroll = () => {
      const y = window.scrollY;
      // 与引擎写入的位置不一致 → 是外部滚动（键盘 / 拖条 / 锚点），同步回来
      if (Math.abs(y - current) > 2) {
        current = y;
        target = y;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const inField = !!t?.closest(
        'input, textarea, select, [contenteditable="true"]'
      );
      if (inField) return;

      const page = window.innerHeight * 0.86;
      const step = window.innerHeight * 0.32;
      let d = 0;
      if (e.key === 'ArrowDown') d = step;
      else if (e.key === 'ArrowUp') d = -step;
      else if (e.key === 'PageDown') d = page;
      else if (e.key === 'PageUp') d = -page;
      else if (e.key === 'Home') {
        target = 0;
        e.preventDefault();
        return;
      } else if (e.key === 'End') {
        target = max;
        e.preventDefault();
        return;
      } else if (e.key === ' ' && !e.shiftKey) {
        // 空格在按钮/链接上聚焦时属于「激活」，不当作翻页
        if (t?.closest('button, a, summary')) return;
        d = page;
      } else return;

      target = Math.min(Math.max(target + d, 0), max);
      e.preventDefault();
    };

    const onAnchorClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)
        return;
      const a = (e.target as HTMLElement | null)?.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (!id || id === '#') return;
      const el = document.querySelector(id);
      if (!el) return;
      e.preventDefault();
      const top =
        el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.13;
      target = Math.min(Math.max(top, 0), max);
      history.replaceState(null, '', id);
    };

    const tick = () => {
      current += (target - current) * 0.115;
      if (Math.abs(target - current) < 0.35) current = target;
      window.scrollTo(0, current);

      const p = max > 0 ? Math.min(Math.max(current / max, 0), 1) : 0;
      root.style.setProperty('--lunai-scroll', p.toFixed(4));

      raf = requestAnimationFrame(tick);
    };

    measure();
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onAnchorClick);
    window.addEventListener('resize', measure);

    const ro = new ResizeObserver(measure);
    ro.observe(document.body);

    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onAnchorClick);
      window.removeEventListener('resize', measure);
      ro.disconnect();
      root.style.removeProperty('--lunai-scroll');
      root.style.scrollBehavior = prevScrollBehavior;
    };
  }, []);

  return null;
}

/**
 * 顶部滚动进度条（与 SmoothScroll 配套，读取 --lunai-scroll）
 */
export function ScrollProgress() {
  return <div className="lunai-progress lunai-progress--on" aria-hidden="true" />;
}
