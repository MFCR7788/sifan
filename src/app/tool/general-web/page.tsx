import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import GeneralWebClient from './general-web-client';

export const metadata: Metadata = buildMetadata('generalWeb', '/tool/general-web');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('generalWeb', '/tool/general-web')} />
      <GeneralWebClient />
    </>
  );
}
