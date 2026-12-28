'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { CONSOLE_GROUPS, CONSOLE_MODULES } from '@/lib/console/modules';
import { moduleAllowed } from '@/lib/console/access';
import type { ConsoleViewer } from '@/lib/console/guard';

/**
 * 内容中台 · 客户端外壳
 *
 * 鉴权已在服务端 layout 完成（requireConsolePage），
 * 这里只负责渲染侧栏与高亮当前模块。
 */
export default function ConsoleShell({
  children,
  viewer,
}: {
  children: React.ReactNode;
  viewer: ConsoleViewer;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  /** 菜单按「角色 → 模块清单」过滤（M8 权限管理；自定义角色同样生效） */
  const visibleModules = CONSOLE_MODULES.filter((m) =>
    moduleAllowed(viewer.modules ?? [], m.id)
  );

  const roleLabel = viewer.roleName || '成员';

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 侧栏 */}
      <aside
        className={`fixed left-0 top-0 z-50 h-full bg-gray-900 text-white transition-all duration-300 ${
          sidebarOpen ? 'w-64' : 'w-0'
        }`}
      >
        <div className="h-full overflow-y-auto p-6">
          <Link href="/" className="group mb-8 block">
            <div className="relative h-7 w-[74px]">
              <Image
                src="/brand/lunai-logo-white.png"
                alt="路耐 LUNAI"
                fill
                className="object-contain object-left"
                priority
              />
            </div>
            <p className="mt-2.5 text-[0.62rem] tracking-[0.16em] text-gray-400">
              内容中台 · 排期 / 工坊 / 看板 / GEO
            </p>
          </Link>

          <nav className="space-y-2">
            <Link
              href="/console"
              className={`flex items-center gap-3 rounded-lg px-4 py-3 transition-colors hover:bg-gray-800 ${
                pathname === '/console' ? 'bg-gray-800 text-white' : 'text-gray-300'
              }`}
            >
              <span className="text-lg">◈</span>
              <span>中台首页</span>
            </Link>

            {CONSOLE_GROUPS.map((group) => {
              const items = visibleModules.filter((m) => m.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group}>
                  <p className="pb-2 pt-4 text-xs font-medium uppercase tracking-wider text-gray-400">
                    {group}
                  </p>
                  {items.map((m) => {
                    const href = `/console${m.href}`;
                    const active = pathname === href || pathname.startsWith(`${href}/`);
                    return (
                      <Link
                        key={m.id}
                        href={href}
                        className={`flex items-center gap-3 rounded-lg px-4 py-3 transition-colors hover:bg-gray-800 ${
                          active ? 'bg-gray-800 text-white' : 'text-gray-300'
                        }`}
                      >
                        <span className="text-base" aria-hidden>
                          {m.icon}
                        </span>
                        <span className="flex-1">{m.name}</span>
                        <span className="lunai-num text-[0.62rem] text-gray-500">
                          {m.id}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              );
            })}

            {/* 帮助 · 操作手册（所有运营/管理员可见，不占模块编号） */}
            <div>
              <p className="pb-2 pt-4 text-xs font-medium uppercase tracking-wider text-gray-400">
                帮助
              </p>
              <Link
                href="/console/manual"
                className={`flex items-center gap-3 rounded-lg px-4 py-3 transition-colors hover:bg-gray-800 ${
                  pathname === '/console/manual' || pathname.startsWith('/console/manual/')
                    ? 'bg-gray-800 text-white'
                    : 'text-gray-300'
                }`}
              >
                <span className="text-base" aria-hidden>
                  📖
                </span>
                <span className="flex-1">操作手册</span>
              </Link>
            </div>
          </nav>
        </div>

        <div className="absolute bottom-0 left-0 right-0 border-t border-gray-700 p-6">
          <Link
            href="/apps"
            className="flex items-center gap-3 rounded-lg px-4 py-3 text-gray-300 transition-colors hover:bg-gray-800"
          >
            <span className="text-lg" aria-hidden>
              ←
            </span>
            <span>返回工作台</span>
          </Link>
        </div>
      </aside>

      {/* 主区 */}
      <main
        className={`transition-all duration-300 ${sidebarOpen ? 'ml-64' : 'ml-0'}`}
      >
        <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
          <div className="flex items-center justify-between px-6 py-4">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="rounded-lg p-2 transition-colors hover:bg-gray-100"
                aria-label={sidebarOpen ? '收起侧栏' : '展开侧栏'}
              >
                <svg
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                </svg>
              </button>
              <h2 className="text-xl font-semibold text-gray-900">内容中台</h2>
              <span className="rounded-full border border-gray-200 px-2.5 py-1 text-xs text-gray-500">
                {CONSOLE_MODULES.filter((m) => m.phase === 'active').length} /{' '}
                {CONSOLE_MODULES.length} 模块可用
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-sm font-medium text-gray-900">{viewer.name}</div>
                <div className="text-xs text-gray-500">{roleLabel}</div>
              </div>
            </div>
          </div>
        </header>

        <div className="p-6">{children}</div>
      </main>
    </div>
  );
}
