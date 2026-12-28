'use client';

import LunaiShell from '@/components/lunai/LunaiShell';
import { LunaiHero, LunaiSection } from '@/components/lunai/Blocks';
import AppCenter from '@/components/apps/AppCenter';
import { APP_MODULES } from '@/lib/apps/registry';

/**
 * 工作台 —— 登录后的公司应用层
 *
 * 2026-12-28 重组：
 *   L1 品牌内容（资源中心 / 商学院 / 应用配置器 / 数字化方案）→ 公开页 /content
 *   L2 工作台（经营 / 营销工具 / 系统）→ 本页，登录后按角色解锁
 *
 * 所有模块由 registry 统一登记，新增模块自动上架（搭积木）。
 */
export default function AppsClient(){
  const workbenchCount = APP_MODULES.filter(
    (m) => m.layer === 'workbench' && m.id !== 'app-center'
  ).length;

  return (
    <LunaiShell>
      <LunaiHero
        eyebrow="Workbench"
        title={
          <>
            工作台

            <span className="mt-2.5 block text-[0.38em] font-normal tracking-[0.05em] text-mist/78">
              经营 · 营销工具 · 系统
            </span>
          </>
        }
        description={`${workbenchCount} 个经营与营销模块在登录后按角色解锁。每个模块独立部署、独立迭代，像积木一样按需组合——今天接一个工具，明天加一块业务能力，无需重构。`}
      />

      <LunaiSection tone="ink2">
        <AppCenter />
      </LunaiSection>
    </LunaiShell>
  );
}
