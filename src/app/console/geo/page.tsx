import GeoAudit from '@/components/console/GeoAudit';
import { requireConsolePage } from '@/lib/console/guard';

/**
 * M6 · GEO 监测中心（服务端守卫）
 *
 * 本轮交付：官网页面体检看板（M6-2 引用率矩阵的前置能力）——
 * 按 GEO 8 项 Checklist 扫描官网真实页面，判定逻辑与 2026-10 的
 * geo_check.py 完全一致（已移植为 src/lib/geo/checklist.ts）。
 *
 * 待接：M6-1 每日自动探测 / M6-3 趋势追踪 / M6-4 未命中问法 / M6-6 关键词库
 */
export default async function GeoModulePage() {
  await requireConsolePage('ops');
  return <GeoAudit />;
}
