import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import RegisterClient from './register-client';

export const metadata: Metadata = buildMetadata('register', '/register');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('register', '/register')} />
      <RegisterClient />
    </>
  );
}
