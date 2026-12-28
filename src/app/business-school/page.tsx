import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import BusinessSchoolClient from './business-school-client';

export const metadata: Metadata = buildMetadata('businessSchool', '/business-school');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('businessSchool', '/business-school')} />
      <BusinessSchoolClient />
    </>
  );
}
