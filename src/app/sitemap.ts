import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/**
 * sitemap.xml —— AI 引擎的页面索引
 *
 * 收录原则：只收录**公开且可索引**的页面。
 * 排除登录/交易/工具页 —— 这些页面对 GEO 无价值（AI 不会引用一个登录页），
 * 且收录会稀释品牌页的抓取权重。
 */

const BASE = `https://${SITE.domain}`;

/** 收录页面清单（路径 + 优先级 + 更新频率） */
const PUBLIC_PAGES: {
  path: string;
  priority: number;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
}[] = [
  { path: '/', priority: 1.0, changeFrequency: 'weekly' },
  { path: '/about', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/solution', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/products', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/franchise', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/qualifications', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/stores', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/content', priority: 0.8, changeFrequency: 'weekly' },
  { path: '/resources', priority: 0.7, changeFrequency: 'daily' },
  { path: '/business-school', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/tool/general-web', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/configurator', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/partner', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/pricing', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/contact', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/manual', priority: 0.5, changeFrequency: 'weekly' },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  return PUBLIC_PAGES.map((p) => ({
    url: `${BASE}${p.path}`,
    lastModified: now,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
