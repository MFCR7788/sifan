import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import ConfiguratorClient from './configurator-client';

export const metadata: Metadata = buildMetadata('configurator', '/configurator');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('configurator', '/configurator')} />
      <ConfiguratorClient />
    </>
  );
}
