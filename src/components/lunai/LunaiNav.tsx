'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import BrandMark from './BrandMark';
import { SITE } from '@/lib/site';

const navItems = [
  { name: '关于路耐', href: '/about' },
  { name: '运营模式', href: '/solution' },
  { name: '资质背书', href: '/qualifications' },
  { name: '加盟合作', href: '/franchise' },
  { name: '应用中心', href: '/apps' },
  { name: '操作手册', href: '/manual' },
  { name: '联系我们', href: '/contact' },
];

/**
 * 内部业务系统入口（员工用，登录后使用）
 * 辅料收发管理系统部署在主站子路径 /aux/，独立 Flask 服务 + 独立会话，
 * 故用普通 <a> 而非 Next Link —— 避免 SPA 路由拦截外部路径跳转。
 */
const systemLinks = [
  { name: '辅料管理', href: 'https://aux.zjsifan.com/' },
];

/**
 * 路耐官网导航（极简编辑风）
 *
 * 动效沿用 nggaigc 的交互语言：
 *  - 导航项 hover 时文字上下翻滚（下层文字上移，顶出同字）
 *  - CTA hover 时文字左移让位、箭头从右侧补位
 *  - 移动端 MENU / CLOSE 双层文字翻滚 + 圆点旋转 270°
 *  - 全屏菜单逐项错位进场（--open-delay 递增）
 *
 * 与原 Navigation（SaaS 业务系统导航）并存，互不影响：
 * 官网层用本组件，SaaS 页面继续用原组件，登录态与充值等逻辑零风险。
 */
export default function LunaiNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
          scrolled
            ? 'border-b border-black/[0.07] bg-white/85 backdrop-blur-xl'
            : 'border-b border-transparent bg-white/0'
        }`}
      >
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between px-6 sm:px-10 md:px-12">
          {/* 官方 LOGO —— 浅色底使用深色版本 */}
          <Link href="/" aria-label="路耐 LUNAI 首页">
            <BrandMark size="md" variant="dark" priority />
          </Link>

          <nav className="hidden items-center gap-9 md:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="lunai-roll text-[0.82rem] tracking-wide text-mist transition-colors duration-300 hover:text-snow"
              >
                <b>{item.name}</b>
                <b className="text-gold-dim" aria-hidden="true">
                  {item.name}
                </b>
              </Link>
            ))}
            {systemLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="lunai-roll text-[0.82rem] tracking-wide text-mist transition-colors duration-300 hover:text-snow"
              >
                <b>{item.name}</b>
                <b className="text-gold-dim" aria-hidden="true">
                  {item.name}
                </b>
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <Link
              href="/login"
              className="lunai-cta group inline-flex items-center justify-center gap-2 rounded-full bg-snow px-5 py-2.5 text-[0.82rem] font-medium tracking-wide text-white transition-opacity hover:opacity-85"
            >
              <span className="lunai-cta-text">系统登录</span>
              <span className="lunai-cta-arrow text-[0.7rem]" aria-hidden="true">
                ↗
              </span>
            </Link>
            <Link
              href="/contact"
              className="lunai-num rounded-full border border-black/[0.1] px-5 py-2.5 text-[0.82rem] font-medium tracking-wide text-snow transition-colors hover:border-black/40"
            >
              {SITE.hotline}
            </Link>
          </div>

          {/* 移动端菜单按钮 —— MENU / CLOSE 文字翻滚 + 圆点旋转 */}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex items-center gap-2.5 py-2 text-snow md:hidden"
            aria-label={open ? '关闭菜单' : '打开菜单'}
            aria-expanded={open}
          >
            <span
              className="lunai-roll lunai-toggle-texts text-[0.78rem] font-medium uppercase tracking-[0.18em]"
              aria-expanded={open}
            >
              <b>Menu</b>
              <b aria-hidden="true">Close</b>
            </span>
            <span
              className="flex items-center gap-[3px] transition-transform duration-500"
              style={{
                transform: open ? 'rotate(270deg)' : 'rotate(0deg)',
              }}
              aria-hidden="true"
            >
              {[0, 1, 2].map((i) => (
                <span key={i} className="block h-[3px] w-[3px] rounded-full bg-current" />
              ))}
            </span>
          </button>
        </div>
      </header>

      {/* 移动端全屏菜单 —— 逐项错位进场 */}
      <div
        className={`fixed inset-0 z-40 bg-white transition-opacity duration-300 md:hidden ${
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden={!open}
      >
        <div className="flex h-full flex-col px-6 pb-10 pt-[92px]">
          <nav className="flex flex-col gap-1 border-t border-black/[0.07] pt-6">
            {navItems.map((item, i) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`lunai-menu-item lunai-display break-keep border-b border-black/[0.07] py-5 text-[1.75rem] text-snow ${
                  open ? 'lunai-menu-item--in' : ''
                }`}
                style={{ '--open-delay': `${120 + i * 55}ms` } as React.CSSProperties}
              >
                <span className="lunai-num mr-4 align-super text-[0.6rem] tracking-[0.2em] text-mute">
                  {String(i + 1).padStart(2, '0')}
                </span>
                {item.name}
              </Link>
            ))}
            {systemLinks.map((item, i) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`lunai-menu-item lunai-display break-keep border-b border-black/[0.07] py-5 text-[1.75rem] text-snow ${
                  open ? 'lunai-menu-item--in' : ''
                }`}
                style={{ '--open-delay': `${120 + (navItems.length + i) * 55}ms` } as React.CSSProperties}
              >
                <span className="lunai-num mr-4 align-super text-[0.6rem] tracking-[0.2em] text-mute">
                  {String(navItems.length + i + 1).padStart(2, '0')}
                </span>
                {item.name}
              </a>
            ))}
          </nav>

          <div className="mt-auto space-y-3">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="lunai-cta group block rounded-full bg-snow px-6 py-3.5 text-center text-sm font-medium text-white"
            >
              <span className="lunai-cta-text">系统登录</span>
              <span className="lunai-cta-arrow" aria-hidden="true">
                ↗
              </span>
            </Link>
            <Link
              href="/contact"
              onClick={() => setOpen(false)}
              className="lunai-num block rounded-full border border-black/[0.1] px-6 py-3.5 text-center text-sm font-medium text-snow"
            >
              {SITE.hotline}
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
