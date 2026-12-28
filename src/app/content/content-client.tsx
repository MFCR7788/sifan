'use client';

import Link from 'next/link';
import LunaiShell from '@/components/lunai/LunaiShell';
import { LunaiHero, LunaiSection } from '@/components/lunai/Blocks';
import BrandContent from '@/components/apps/BrandContent';
import { APP_MODULES } from '@/lib/apps/registry';

/**
 * 品牌内容 —— 面向访客的公开内容入口
 *
 * 2026-12-28 从 /apps 拆出：这 4 项（资源中心 / 商学院 / 应用配置器 /
 * 数字化方案）是品牌站的内容，游客无需登录即可查看，不该混在工作台里。
 * 工作台（经营 / 营销工具 / 系统）留在 /apps，登录后进入。
 */
export default function ContentClient(){
  const brandCount = APP_MODULES.filter((m) => m.layer === 'brand').length;

  return (
    <LunaiShell>
      <LunaiHero
        eyebrow="Brand Content"
        title={
          <>
            品牌内容

            <span className="mt-2.5 block text-[0.38em] font-normal tracking-[0.05em] text-mist/78">
              资料 · 课程 · 自助配置 · 方案总览
            </span>
          </>
        }
        description={`${brandCount} 项内容面向访客开放，无需登录。行业资讯、门店课程、系统自助配置与数字化方案集中在这里；经营与营销工具则在登录后的工作台中按角色解锁。`}
      >
        <Link
          href="/apps"
          className="inline-flex items-center gap-2 rounded-full border border-black/[0.1] px-6 py-3 text-sm tracking-wide text-snow transition-colors hover:border-black/40"
        >
          进入工作台
          <span aria-hidden="true" className="text-[0.75rem]">
            ↗
          </span>
        </Link>
      </LunaiHero>

      <LunaiSection tone="ink2">
        <BrandContent />
      </LunaiSection>
    </LunaiShell>
  );
}
