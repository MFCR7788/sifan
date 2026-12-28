import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import ContentClient from './content-client';

export const metadata: Metadata = buildMetadata('content', '/content');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('content', '/content')} />
      <ContentClient />
    </>
  );
}
