import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import LunaiShell from '@/components/lunai/LunaiShell';
import { LunaiHero, LunaiSection } from '@/components/lunai/Blocks';
import { JsonLd, breadcrumbLd, faqLd, webPageLd } from '@/components/seo/JsonLd';
import { PRODUCTS, getProduct, productLd } from '@/lib/products';

interface Props {
  params: Promise<{ slug: string }>;
}

/** 静态生成全部产品页 */
export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = getProduct(slug);
  if (!p) return { title: '产品未找到 · 路耐 LUNAI' };

  return {
    title: `${p.name} · 参数与选购 | 路耐 LUNAI`,
    description: `${p.summary}。${p.description.slice(0, 60)}… 产地 ${p.specs[p.specs.length - 1]?.value ?? '浙江杭州'}。`,
    alternates: {
      canonical: `https://www.zjsifan.com/products/${p.slug}`,
    },
    openGraph: {
      title: `${p.name} · 路耐 LUNAI`,
      description: p.summary,
      url: `https://www.zjsifan.com/products/${p.slug}`,
      siteName: '路耐 LUNAI',
      locale: 'zh_CN',
      type: 'website',
    },
  };
}

export default async function ProductDetailPage({ params }: Props) {
  const { slug } = await params;
  const p = getProduct(slug);
  if (!p) notFound();

  const breadcrumb = [
    { name: '首页', href: '/' },
    { name: '产品库', href: '/products' },
    { name: p.name, href: `/products/${p.slug}` },
  ];

  return (
    <LunaiShell>
      <JsonLd
        data={[
          webPageLd({
            name: p.name,
            description: p.summary,
            path: `/products/${p.slug}`,
            breadcrumb,
          }),
          breadcrumbLd(breadcrumb),
          productLd(p),
          faqLd(p.faq),
        ]}
      />

      <LunaiHero
        eyebrow={p.series}
        title={
          <>
            {p.name}

            <span className="mt-2.5 block text-[0.38em] font-normal tracking-[0.05em] text-mist/78">
              {p.summary}
            </span>
          </>
        }
        description={p.description}
      />

      <LunaiSection tone="ink2">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* 图片 */}
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-xl border border-black/[0.07] bg-white">
              <Image
                src={p.image}
                alt={`${p.name} —— ${p.series} ${p.category}系列 ${p.summary}`}
                width={800}
                height={1000}
                priority
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="h-full w-full object-cover"
              />
            </div>
            <p className="lunai-num mt-4 text-xs tracking-wide text-mist/75">
              SKU {p.sku}
            </p>
          </div>

          {/* 参数与 FAQ */}
          <div className="lg:col-span-7">
            <h2 className="lunai-serif text-xl text-snow">技术参数</h2>
            <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-5 border-t border-black/[0.07] pt-6 sm:grid-cols-2">
              {p.specs.map((s) => (
                <div
                  key={s.name}
                  className="flex items-baseline justify-between gap-4 border-b border-black/[0.05] pb-3"
                >
                  <dt className="text-sm text-mute">{s.name}</dt>
                  <dd className="lunai-num text-right text-sm text-snow">{s.value}</dd>
                </div>
              ))}
            </dl>

            <h2 className="lunai-serif mt-14 text-xl text-snow">适用场景</h2>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {p.scenarios.map((sc) => (
                <span
                  key={sc}
                  className="rounded-md border border-black/[0.07] px-3 py-1.5 text-sm text-mist/85"
                >
                  {sc}
                </span>
              ))}
            </div>

            {/* FAQ —— 与 Schema 的 question/answer 完全一致 */}
            <h2 className="lunai-serif mt-14 text-xl text-snow">常见问题</h2>
            <div className="mt-6 space-y-6">
              {p.faq.map((f) => (
                <div key={f.question} className="border-t border-black/[0.07] pt-5">
                  <h3 className="text-base font-medium text-snow">{f.question}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-mist/90">
                    {f.answer}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-12 flex flex-wrap items-center gap-5">
              <span className="lunai-serif text-3xl text-snow">
                ¥{p.price}
                <span className="ml-1 text-sm text-mist/75">起</span>
              </span>
              <Link
                href="/contact"
                className="rounded-full bg-snow px-7 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-85"
              >
                咨询加盟与团购
              </Link>
              <Link
                href="/products"
                className="text-sm tracking-wide text-gold-dim underline decoration-gold/40 underline-offset-4 transition-colors hover:text-gold"
              >
                返回产品库
              </Link>
            </div>
          </div>
        </div>
      </LunaiSection>
    </LunaiShell>
  );
}
