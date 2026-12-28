import type { Metadata } from 'next';
import { Suspense } from 'react';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import ResourcesClient from './resources-client';

export const metadata: Metadata = buildMetadata('resources', '/resources');

export default function Page() {
  // 客户端组件用了 useSearchParams（分类/资源筛选），必须包在 Suspense 内，
  // 否则静态生成阶段会报错：缺少 Suspense boundary。
  return (
    <>
      <JsonLd data={pageLd('resources', '/resources')} />
      <Suspense
        fallback={
          <div className="min-h-screen bg-ink" aria-hidden>
            <div className="mx-auto max-w-[1400px] animate-pulse px-6 py-32 sm:px-10 md:px-16">
              <div className="h-10 w-64 rounded bg-black/[0.06]" />
              <div className="mt-6 h-4 w-96 rounded bg-black/[0.04]" />
            </div>
          </div>
        }
      >
        <ResourcesClient />
      </Suspense>
    </>
  );
}
