import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import ContactClient from './contact-client';

export const metadata: Metadata = buildMetadata('contact', '/contact');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('contact', '/contact')} />
      <ContactClient />
    </>
  );
}
