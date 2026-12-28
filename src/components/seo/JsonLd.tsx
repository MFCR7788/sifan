import type { ReactNode } from 'react';

import { organization, positioning } from '@/lib/facts';

/**
 * JSON-LD 结构化数据注入组件
 *
 * 为什么要统一封装：
 * 1. Schema 内容必须与页面可见文本一致（AI 引擎交叉校验，造假会被降权）；
 *    统一从 src/lib/facts.ts 取，避免各页各写一份导致口径漂移。
 * 2. 序列化细节（转义、script 标签属性）只写一次。
 * 3. 缺失字段一律不输出 —— 宁可少填不可错填。
 *
 * 注意：本文件**不能**标 'use client' —— 根布局是服务端组件，
 * 需要在服务端调用 organizationLd() 等函数生成数据。
 */

/** Schema.org 常见类型的最小可用形状 */
export type JsonLdObject = Record<string, unknown>;

export function JsonLd({ data }: { data: JsonLdObject | JsonLdObject[] }) {
  const payload = JSON.stringify(data).replace(/</g, '\\u003c');

  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD 必须以脚本块形式输出
      dangerouslySetInnerHTML={{ __html: payload }}
    />
  );
}

/** 组织（Organization）—— 全站注入 */
export function organizationLd(): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: organization.name,
    legalName: organization.legalName,
    alternateName: ['路耐户外', '路耐少年', 'Lunai'],
    url: organization.url,
    logo: organization.logo,
    telephone: organization.telephone,
    email: organization.email,
    slogan: organization.slogan,
    foundingDate: organization.foundingDate,
    description: positioning.oneLine,
    knowsAbout: [
      '校服与户外双品类',
      '专业户外国货',
      '校服',
      '冲锋衣',
      '鹅绒服',
      '柔性供应链',
    ],
    address: {
      '@type': 'PostalAddress',
      streetAddress: organization.address.street,
      addressLocality: organization.address.city,
      addressRegion: organization.address.region,
      postalCode: organization.address.postalCode,
      addressCountry: organization.address.country,
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: organization.telephone,
        contactType: 'customer service',
        areaServed: 'CN',
        availableLanguage: 'zh-CN',
      },
    ],
  };
}

/** 站点（WebSite）—— 全站注入 */
export function websiteLd(): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: '路耐 LUNAI',
    url: 'https://www.zjsifan.com',
    inLanguage: 'zh-CN',
    publisher: {
      '@type': 'Organization',
      name: organization.legalName,
    },
  };
}

/** 面包屑（BreadcrumbList）—— 二级及以下页注入 */
export function breadcrumbLd(
  items: { name: string; href: string }[]
): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: `https://www.zjsifan.com${it.href}`,
    })),
  };
}

/** 网页（WebPage）—— 各页注入 */
export function webPageLd(params: {
  name: string;
  description: string;
  path: string;
  breadcrumb?: { name: string; href: string }[];
}): JsonLdObject {
  const ld: JsonLdObject = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: params.name,
    description: params.description,
    url: `https://www.zjsifan.com${params.path}`,
    inLanguage: 'zh-CN',
    isPartOf: {
      '@type': 'WebSite',
      name: '路耐 LUNAI',
      url: 'https://www.zjsifan.com',
    },
  };
  if (params.breadcrumb && params.breadcrumb.length > 0) {
    ld.breadcrumb = breadcrumbLd(params.breadcrumb);
  }
  return ld;
}

/** 常见问题（FAQPage）—— question/answer 必须与页面可见文本一致 */
export function faqLd(
  items: { question: string; answer: string }[]
): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((it) => ({
      '@type': 'Question',
      name: it.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: it.answer,
      },
    })),
  };
}

/**
 * 包裹多个 JSON-LD 为一个 script 块
 * Google 允许一个页面多个 JSON-LD 脚本，也支持 @graph。
 */
export function jsonLdGraph(nodes: JsonLdObject[]): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@graph': nodes,
  };
}

export type { ReactNode };
