import type { Metadata } from 'next';
import Link from 'next/link';
import LunaiShell from '@/components/lunai/LunaiShell';
import { LunaiHero, LunaiSection } from '@/components/lunai/Blocks';
import { JsonLd, breadcrumbLd, webPageLd } from '@/components/seo/JsonLd';
import { buildMetadata } from '@/lib/seo';
import { PRODUCTS, productLd } from '@/lib/products';
import { productFacts } from '@/lib/facts';

export const metadata: Metadata = buildMetadata('products', '/products');

const BREADCRUMB = [
  { name: '首页', href: '/' },
  { name: '产品库', href: '/products' },
];

export default function ProductsPage() {
  return (
    <LunaiShell>
      <JsonLd
        data={[
          webPageLd({
            name: '路耐 LUNAI 产品库',
            description: '校服与户外双线产品参数可验证。',
            path: '/products',
            breadcrumb: BREADCRUMB,
          }),
          breadcrumbLd(BREADCRUMB),
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: '路耐 LUNAI 产品列表',
            numberOfItems: PRODUCTS.length,
            itemListElement: PRODUCTS.map((p, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              url: `https://www.zjsifan.com/products/${p.slug}`,
              name: p.name,
            })),
          },
          ...PRODUCTS.map((p) => productLd(p)),
        ]}
      />

      <LunaiHero
        eyebrow="Products"
        title={
          <>
            产品库

            <span className="mt-2.5 block text-[0.38em] font-normal tracking-[0.05em] text-mist/78">
              校服与户外双线 · 参数可验证
            </span>
          </>
        }
        description={`冲锋衣防水 ${productFacts.waterproofMm}mm，鹅绒服 ${productFacts.downContent} 充绒 ${productFacts.downFillGram}g，面料 ${productFacts.fabricGsm}g/m²，产地 ${productFacts.origin}。每一项参数都可核对，不使用「高品质」这类无法验证的描述。`}
      />

      <LunaiSection tone="ink2">
        <div className="space-y-16">
          {PRODUCTS.map((p, idx) => (
            <article
              key={p.slug}
              className="grid grid-cols-1 gap-8 border-t border-black/[0.07] pt-12 lg:grid-cols-12 lg:gap-12"
            >
              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-xl border border-black/[0.07] bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.image}
                    alt={`${p.name} —— ${p.series} ${p.category}系列`}
                    width={800}
                    height={1000}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="lunai-num mt-4 text-xs tracking-wide text-mist/75">
                  SKU {p.sku}
                </p>
              </div>

              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-full border border-black/[0.09] px-3 py-1 text-[0.68rem] tracking-[0.14em] text-mist/85">
                    {p.series}
                  </span>
                  <span className="rounded-full border border-gold/30 bg-gold/[0.07] px-3 py-1 text-[0.68rem] tracking-[0.14em] text-gold-dim">
                    {p.category}
                  </span>
                </div>

                <h2 className="lunai-serif mt-5 text-2xl leading-snug text-snow md:text-3xl">
                  {p.name}
                </h2>
                <p className="mt-4 text-base leading-relaxed text-mist md:text-lg">
                  {p.description}
                </p>

                {/* 参数表 —— 可验证事实 */}
                <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-black/[0.07] pt-6 sm:grid-cols-3">
                  {p.specs.map((s) => (
                    <div key={s.name}>
                      <dt className="text-xs tracking-[0.12em] text-mute">
                        {s.name}
                      </dt>
                      <dd className="lunai-num mt-1.5 text-sm text-snow">{s.value}</dd>
                    </div>
                  ))}
                </dl>

                {/* 适用场景 */}
                <div className="mt-6 flex flex-wrap gap-2">
                  {p.scenarios.map((sc) => (
                    <span
                      key={sc}
                      className="rounded-md border border-black/[0.07] px-2.5 py-1 text-[0.72rem] text-mist/85"
                    >
                      {sc}
                    </span>
                  ))}
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-5">
                  <span className="lunai-serif text-2xl text-snow">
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
                    href={`/products/${p.slug}`}
                    className="text-sm tracking-wide text-gold-dim underline decoration-gold/40 underline-offset-4 transition-colors hover:text-gold"
                  >
                    查看完整参数与 FAQ
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </LunaiSection>
    </LunaiShell>
  );
}
