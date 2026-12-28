import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import AboutClient from './about-client';

export const metadata: Metadata = buildMetadata('about', '/about');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('about', '/about')} />
      <AboutClient />
    </>
  );
}
