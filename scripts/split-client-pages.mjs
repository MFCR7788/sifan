#!/usr/bin/env node
/**
 * 把 'use client' 的页面拆成「服务端壳 + 客户端内容」
 *
 * 背景：Next.js App Router 只允许服务端组件导出 metadata。
 * 现有公开页全部是 'use client'，导致 41 个页面共用 layout.tsx 的一个 title，
 * AI 引擎无法区分页面主题。
 *
 * 做法：
 *   src/app/<route>/page.tsx        → 服务端壳：export const metadata + 渲染客户端内容
 *   src/app/<route>/<name>-client.tsx → 客户端内容（原页面逻辑搬家）
 *
 * 只处理需要独立 metadata 的公开页；登录/交易/工具页不动。
 *
 * 用法：node scripts/split-client-pages.mjs [--dry]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry');

/** 需要独立 metadata 的公开页 → seo key */
const TARGETS = [
  ['src/app/about/page.tsx', 'about', 'about', '/about'],
  ['src/app/solution/page.tsx', 'solution', 'solution', '/solution'],
  ['src/app/qualifications/page.tsx', 'qualifications', 'qualifications', '/qualifications'],
  ['src/app/franchise/page.tsx', 'franchise', 'franchise', '/franchise'],
  ['src/app/contact/page.tsx', 'contact', 'contact', '/contact'],
  ['src/app/pricing/page.tsx', 'pricing', 'pricing', '/pricing'],
  ['src/app/partner/page.tsx', 'partner', 'partner', '/partner'],
  ['src/app/business-school/page.tsx', 'businessSchool', 'business-school', '/business-school'],
  ['src/app/configurator/page.tsx', 'configurator', 'configurator', '/configurator'],
  ['src/app/manual/page.tsx', 'manual', 'manual', '/manual'],
  ['src/app/tool/general-web/page.tsx', 'generalWeb', 'general-web', '/tool/general-web'],
  ['src/app/resources/page.tsx', 'resources', 'resources', '/resources'],
];

for (const [relPath, seoKey, compName, routePath] of TARGETS) {
  const abs = join(ROOT, relPath);
  if (!existsSync(abs)) {
    console.error(`✗ 找不到 ${relPath}`);
    continue;
  }
  const src = readFileSync(abs, 'utf8');

  // 已是服务端组件（无 'use client'）则跳过
  if (!/^\s*'use client'/.test(src)) {
    console.log(`- 跳过（已是服务端组件）${relPath}`);
    continue;
  }

  const dir = dirname(abs);
  const clientRel = join('src/app', routePath.replace(/^\//, ''), `${compName}-client.tsx`);
  const clientAbs = join(ROOT, clientRel);

  if (existsSync(clientAbs)) {
    console.log(`- 跳过（客户端文件已存在）${clientRel}`);
    continue;
  }

  // 1) 客户端内容：原样搬走，保留 'use client'
  const clientSrc = src.replace(
    /export default function (\w+)\(/,
    `export default function ${compName}Client(`
  );
  writeFileSync(clientAbs, clientSrc);

  // 2) 服务端壳
  const shell = `import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import ${compName}Client from './${compName}-client';

export const metadata: Metadata = buildMetadata('${seoKey}', '${routePath}');

export default function Page() {
  return <${compName}Client />;
}
`;
  writeFileSync(abs, shell);

  console.log(`✓ ${relPath} → 壳 + ${basename(clientRel)}`);
}

console.log(DRY ? '\n[dry-run] 未写入' : '\n完成');
