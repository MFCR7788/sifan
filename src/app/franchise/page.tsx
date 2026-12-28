import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import FranchiseClient from './franchise-client';

export const metadata: Metadata = buildMetadata('franchise', '/franchise');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('franchise', '/franchise')} />
      <FranchiseClient />
    </>
  );
}
