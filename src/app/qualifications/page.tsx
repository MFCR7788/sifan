import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import QualificationsClient from './qualifications-client';

export const metadata: Metadata = buildMetadata('qualifications', '/qualifications');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('qualifications', '/qualifications')} />
      <QualificationsClient />
    </>
  );
}
