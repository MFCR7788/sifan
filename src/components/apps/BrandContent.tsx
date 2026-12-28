'use client';

import { useMemo } from 'react';
import Reveal from '@/components/lunai/Reveal';
import { APP_MODULES } from '@/lib/apps/registry';
import { splitByLayer } from '@/lib/apps/guard';
import { ModuleCard } from './ModuleCard';

/**
 * 品牌内容（公开，无需登录）
 *
 * 这 4 项（资源中心 / 商学院 / 应用配置器 / 数字化方案）是品牌站的内容，
 * 不是工作台里的模块 —— 游客就可以看。2026-12-28 从 /apps 拆到 /content，
 * 工作台 /apps 只保留登录后的经营 / 营销工具 / 系统模块。
 *
 * 数据仍来自同一份 registry（layer: 'brand'），新增品牌内容只需登记一条。
 */
export default function BrandContent() {
  const brandModules = useMemo(() => splitByLayer(APP_MODULES).brand, []);

  return (
    <Reveal>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {brandModules.map((m) => (
          <ModuleCard key={m.id} module={m} locked={false} />
        ))}
      </div>
    </Reveal>
  );
}
