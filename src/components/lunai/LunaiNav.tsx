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
  { name: '联系我们', href: '/contact' },
];

/**
 * 路耐官网导航（极简编辑风）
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

          <nav className="hidden items-center gap-8 md:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-[0.82rem] tracking-wide text-mist transition-colors duration-300 hover:text-snow"
              >
                {item.name}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <Link
              href="/login"
              className="rounded-full bg-snow px-5 py-2.5 text-[0.82rem] font-medium tracking-wide text-white transition-opacity hover:opacity-80"
            >
              系统登录
            </Link>
            <Link
              href="/contact"
              className="lunai-num rounded-full border border-black/[0.1] px-5 py-2.5 text-[0.82rem] font-medium tracking-wide text-snow transition-colors hover:border-black/40"
            >
              {SITE.hotline}
            </Link>
          </div>

          {/* 移动端菜单按钮 */}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.1] text-snow md:hidden"
            aria-label={open ? '关闭菜单' : '打开菜单'}
            aria-expanded={open}
          >
            <span className="relative block h-[10px] w-[18px]">
              <span
                className={`absolute left-0 block h-px w-full bg-current transition-all duration-300 ${
                  open ? 'top-1 rotate-45' : 'top-0'
                }`}
              />
              <span
                className={`absolute left-0 block h-px w-full bg-current transition-all duration-300 ${
                  open ? 'top-1 -rotate-45' : 'top-2'
                }`}
              />
            </span>
          </button>
        </div>
      </header>

      {/* 移动端抽屉 */}
      <div
        className={`fixed inset-0 z-40 bg-white transition-opacity duration-300 md:hidden ${
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden={!open}
      >
        <div className="flex h-full flex-col px-6 pb-10 pt-[92px]">
          <div className="mb-8 border-b border-black/[0.07] pb-8">
            <BrandMark size="lg" variant="dark" />
          </div>

          <nav className="flex flex-col gap-1">
            {navItems.map((item, i) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="lunai-display break-keep border-b border-black/[0.07] py-5 text-[1.75rem] text-snow transition-colors hover:text-gold-dim"
                style={{
                  transitionDelay: `${i * 40}ms`,
                  opacity: open ? 1 : 0,
                  transform: open ? 'translateY(0)' : 'translateY(10px)',
                  transition:
                    'opacity 400ms ease, transform 400ms ease, color 200ms ease',
                }}
              >
                {item.name}
              </Link>
            ))}
          </nav>

          <div className="mt-auto space-y-3">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="block rounded-full bg-snow px-6 py-3.5 text-center text-sm font-medium text-white"
            >
              系统登录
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
