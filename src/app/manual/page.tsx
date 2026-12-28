import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import ManualClient from './manual-client';

export const metadata: Metadata = buildMetadata('manual', '/manual');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('manual', '/manual')} />
      <ManualClient />
    </>
  );
}
