import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import PricingClient from './pricing-client';

export const metadata: Metadata = buildMetadata('pricing', '/pricing');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('pricing', '/pricing')} />
      <PricingClient />
    </>
  );
}
