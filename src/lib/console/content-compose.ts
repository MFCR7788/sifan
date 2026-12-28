/**
 * 内容中台 · 母版 → 可巡检 Markdown
 *
 * GEO 8 项 Checklist 的判定面向「内容稿」（Markdown 结构）。
 * 母版是结构化字段，巡检前需拼回一篇文章 —— 拼法直接决定得分是否可信：
 *
 *   1. **不输出 `# 标题`**：check01 取「首个段落」，若标题在最前，
 *      被判 80 字的就是标题而不是钩子，语义就错了。钩子才是「首段直答」。
 *   2. FAQ 放最后：check05 从 FAQ 标题往下数到下一个 `^#{1,2}` 为止，
 *      放末尾才能保证计数不被后面的 H2 截断；每个问题用 `### 问题`。
 *   3. 空字段不输出空标题：避免制造「非问句标题」拉低 check04 的问句占比。
 */

import type { ContentKeyDataItem, ContentFaqItem } from '@/storage/database/shared/schema';

export interface ComposeSource {
  hook?: string | null;
  productSku?: string | null;
  keyData?: ContentKeyDataItem[] | null;
  scenarios?: string[] | null;
  faqs?: ContentFaqItem[] | null;
  brandAnchors?: string[] | null;
  body?: string | null;
}

export function composeMasterText(m: ComposeSource): string {
  const parts: string[] = [];

  if (m.hook?.trim()) parts.push(m.hook.trim());

  const kd = (m.keyData ?? []).filter((x) => x && (x.label || x.value));
  if (kd.length > 0) {
    parts.push(
      ['## 关键数据', ...kd.map((x) => `- ${x.label}：${x.value}`)].join('\n')
    );
  }

  const sc = (m.scenarios ?? []).filter(Boolean);
  if (sc.length > 0) {
    parts.push(['## 适用场景', ...sc.map((s) => `- ${s}`)].join('\n'));
  }

  const anchors = (m.brandAnchors ?? []).filter(Boolean);
  if (anchors.length > 0) {
    parts.push(`品牌锚点：${anchors.join(' · ')}`);
  }

  // 母版挂了 SKU 就带上一行：第 8 项（Schema/一致）会校验 sku/货号，
  // 内容稿里写清 SKU 本身就是 GEO 要求的一部分，不是为了让分数好看
  if (m.productSku?.trim()) {
    parts.push(`SKU：${m.productSku.trim()}`);
  }

  if (m.body?.trim()) parts.push(m.body.trim());

  const faqs = (m.faqs ?? []).filter((x) => x && (x.q || x.a));
  if (faqs.length > 0) {
    parts.push(
      ['## 常见问题', ...faqs.flatMap((f) => [`### ${f.q || '（未填问题）'}`, f.a || ''])].join('\n\n')
    );
  }

  return parts.join('\n\n');
}
