import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import AppsClient from './apps-client';

export const metadata: Metadata = buildMetadata('apps', '/apps');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('apps', '/apps')} />
      <AppsClient />
    </>
  );
}
