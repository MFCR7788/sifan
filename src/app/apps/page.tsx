'use client';

import LunaiShell from '@/components/lunai/LunaiShell';
import { LunaiHero, LunaiSection } from '@/components/lunai/Blocks';
import AppCenter from '@/components/apps/AppCenter';
import { APP_MODULES } from '@/lib/apps/registry';

/**
 * 应用中心 —— 公司应用层统一入口
 *
 * 2026-12-28 重组为两层：
 *   L1 品牌层 —— 游客可见（资源中心 / 商学院 / 应用配置器 / 数字化方案）
 *   L2 工作台 —— 登录后按角色解锁（经营 / 营销工具 / 系统）
 *
 * 所有模块由 registry 统一登记，新增模块自动上架（搭积木）。
 */
export default function AppsPage() {
  const brandCount = APP_MODULES.filter((m) => m.layer === 'brand').length;
  const workbenchCount = APP_MODULES.filter((m) => m.layer === 'workbench').length;

  return (
    <LunaiShell>
      <LunaiHero
        eyebrow="App Center"
        title={
          <>
            应用中心

            <span className="mt-2.5 block text-[0.38em] font-normal tracking-[0.05em] text-mist/78">
              品牌内容入口 · 工作台统一入口
            </span>
          </>
        }
        description={`${brandCount} 项品牌内容对访客开放，${workbenchCount} 个经营与营销模块在登录后按角色解锁。每个模块独立部署、独立迭代，像积木一样按需组合——今天接一个工具，明天加一块业务能力，无需重构。`}
      />

      <LunaiSection tone="ink2">
        <AppCenter />
      </LunaiSection>
    </LunaiShell>
  );
}
