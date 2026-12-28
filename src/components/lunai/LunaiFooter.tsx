'use client';

import Link from 'next/link';
import BrandMark from './BrandMark';
import { SITE } from '@/lib/site';

const columns = [
  {
    title: '品牌',
    links: [
      { name: '关于路耐', href: '/about' },
      { name: '运营模式', href: '/solution' },
      { name: '资质背书', href: '/qualifications' },
      { name: '品牌内容', href: '/content' },
    ],
  },
  {
    title: '内容',
    links: [
      { name: '资源中心', href: '/resources' },
      { name: '商学院', href: '/business-school' },
      { name: '应用配置器', href: '/configurator' },
      { name: '数字化方案', href: '/tool/general-web' },
    ],
  },
  {
    title: '合作',
    links: [
      { name: '加盟合作', href: '/franchise' },
      { name: '门店模型', href: '/franchise' },
      { name: '渠道合作', href: '/partner' },
      { name: '品牌授权', href: '/contact' },
    ],
  },
  {
    title: '系统',
    links: [
      { name: '工作台', href: '/apps' },
      { name: '操作手册', href: '/manual' },
      { name: '智慧零售系统', href: '/login' },
      { name: '注册账号', href: '/register' },
    ],
  },
];

/**
 * 路耐官网页脚（极简编辑风）
 * 四象限布局 + 圆形回顶按钮，浅色体系。
 */
export default function LunaiFooter() {
  return (
    <footer className="border-t border-black/[0.07] bg-white">
      <div className="mx-auto max-w-[1440px] px-6 sm:px-10 md:px-12">
        {/* 上部：品牌叙事 + 链接列 + 联系 */}
        <div className="grid grid-cols-1 gap-14 py-20 md:grid-cols-12 md:py-28">
          <div className="md:col-span-5">
            <BrandMark size="xl" variant="dark" />
            <p className="mt-8 max-w-sm text-sm leading-relaxed text-mist">
              {SITE.company}旗下「{SITE.brand}」主品牌，
              <br />
              下设路耐少年与路耐户外两条产品系列。
              <br />
              以自有源头工厂、柔性供应链与数字化系统，
              <br />
              支撑一个可复制的门店模型。
            </p>
            <div className="mt-9 space-y-2.5">
              <div className="flex items-baseline gap-4 text-sm">
                <span className="lunai-tag w-16 shrink-0">加盟热线</span>
                <span className="lunai-num text-snow">{SITE.hotline}</span>
              </div>
              <div className="flex items-baseline gap-4 text-sm">
                <span className="lunai-tag w-16 shrink-0">邮箱</span>
                <span className="text-snow/80">{SITE.email}</span>
              </div>
              <div className="flex items-baseline gap-4 text-sm">
                <span className="lunai-tag w-16 shrink-0">总部</span>
                <span className="text-mist">{SITE.headquarters}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-10 md:col-span-7 lg:grid-cols-4">
            {columns.map((col) => (
              <div key={col.title}>
                <h3 className="lunai-caps text-[0.62rem] text-snow/70">{col.title}</h3>
                <ul className="mt-6 space-y-3.5">
                  {col.links.map((l) => (
                    <li key={l.name}>
                      <Link
                        href={l.href}
                        className="text-sm text-mist transition-colors duration-300 hover:text-snow"
                      >
                        {l.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* 资质条 */}
        <div className="grid grid-cols-2 gap-x-8 gap-y-6 border-t border-black/[0.07] py-10 md:grid-cols-4">
          {[
            { k: '特许经营备案', v: SITE.franchiseFilingNo },
            { k: '增值电信业务许可', v: SITE.icpFilingNo },
            { k: '区域资质', v: SITE.regionalQualificationShort },
            { k: '平台资质', v: SITE.douyinService },
          ].map((c) => (
            <div key={c.k}>
              <div className="lunai-tag">{c.k}</div>
              <div className="lunai-num mt-2 text-xs leading-relaxed text-snow/75">
                {c.v}
              </div>
            </div>
          ))}
        </div>

        {/* 底部版权 */}
        <div className="flex flex-col gap-5 border-t border-black/[0.07] py-8 text-xs text-mist md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} 浙江思杋服饰有限公司　保留所有权利
          </p>
          <div className="flex items-center gap-8">
            <Link
              href="/"
              className="group inline-flex items-center gap-1.5 transition-colors hover:text-snow"
            >
              继续探索
              <span className="lunai-arrow">↗</span>
            </Link>
            <p className="lunai-num tracking-wide text-mute">
              运营模式及公司简介 V2.1 · 2026 年 11 月
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
