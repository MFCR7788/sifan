import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import SolutionClient from './solution-client';

export const metadata: Metadata = buildMetadata('solution', '/solution');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('solution', '/solution')} />
      <SolutionClient />
    </>
  );
}
