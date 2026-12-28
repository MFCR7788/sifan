import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/**
 * robots.txt —— 告诉爬虫「哪些该抓、哪些别抓」
 *
 * 允许：全部公开页
 * 禁止：登录态、后台、交易、AI 工具页（对 GEO 无价值且稀释权重）
 */

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/admin/',
          '/login',
          '/register',
          '/profile',
          '/recharge',
          '/payment',
          '/orders/',
          '/apps',
          '/console',
          '/console-manual',
          '/tool/',
          '/scan',
        ],
      },
    ],
    sitemap: `https://${SITE.host}/sitemap.xml`,
    host: `https://${SITE.host}`,
  };
}
