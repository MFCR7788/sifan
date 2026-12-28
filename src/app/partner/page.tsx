import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import PartnerClient from './partner-client';

export const metadata: Metadata = buildMetadata('partner', '/partner');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('partner', '/partner')} />
      <PartnerClient />
    </>
  );
}
