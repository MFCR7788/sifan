import type { Metadata } from 'next';
import { buildMetadata, pageLd } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import LoginClient from './login-client';

export const metadata: Metadata = buildMetadata('login', '/login');

export default function Page() {
  return (
    <>
      <JsonLd data={pageLd('login', '/login')} />
      <LoginClient />
    </>
  );
}
