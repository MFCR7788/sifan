import GeoAudit from '@/components/console/GeoAudit';
import GeoMonitor from '@/components/console/GeoMonitor';
import { requireConsolePage } from '@/lib/console/guard';

/**
 * M6 · GEO 监测中心（服务端守卫）
 *
 * 两块能力：
 *   1. 官网页面体检看板（GeoAudit）——按 GEO 8 项 Checklist 扫描官网真实页面
 *   2. 引用率监测（GeoMonitor）——问法库 × AI 平台探测、引用率矩阵 / 趋势 /
 *      未命中问法 / 同名干扰 / 手工录入 / 自动探测 / 实时探针
 */
export default async function GeoModulePage() {
  await requireConsolePage('ops', '/console', '/geo');
  return (
    <div className="space-y-8">
      <GeoAudit />
      <div>
        <h3 className="mb-3 text-base font-semibold text-gray-900">AI 引擎引用率监测</h3>
        <GeoMonitor />
      </div>
    </div>
  );
}
