/**
 * 动效全局闸门
 *
 * 开场遮罩（Preloader）放行后广播一次「就绪」，
 * 让首屏那些本该在遮罩退场瞬间起势的动画（如 Hero 逐字入场）
 * 不会在遮罩背后空放一遍。
 */
export const LUNAI_READY_EVENT = 'lunai:ready';

export function markReady() {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.lunaiReady = '1';
  window.dispatchEvent(new Event(LUNAI_READY_EVENT));
}

export function isReady() {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.dataset.lunaiReady === '1'
  );
}

export function onReady(cb: () => void) {
  if (typeof window === 'undefined') return () => {};
  if (isReady()) {
    cb();
    return () => {};
  }
  window.addEventListener(LUNAI_READY_EVENT, cb, { once: true });
  return () => window.removeEventListener(LUNAI_READY_EVENT, cb);
}
