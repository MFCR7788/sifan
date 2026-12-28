import type { Metadata } from 'next';
import Link from 'next/link';
import LunaiShell from '@/components/lunai/LunaiShell';
import { LunaiHero, LunaiSection } from '@/components/lunai/Blocks';
import { JsonLd, breadcrumbLd, webPageLd } from '@/components/seo/JsonLd';
import { buildMetadata } from '@/lib/seo';
import { storeFacts, address } from '@/lib/facts';

export const metadata: Metadata = buildMetadata('stores', '/stores');

const BREADCRUMB = [
  { name: '首页', href: '/' },
  { name: '门店网络', href: '/stores' },
];

/** LocalBusiness Schema —— 无真实评分不填 aggregateRating */
const localBusinessLd = {
  '@context': 'https://schema.org',
  '@type': 'Store',
  name: storeFacts.name,
  brand: {
    '@type': 'Brand',
    name: storeFacts.brand,
  },
  description: `${storeFacts.name}，路耐 LUNAI 杭州首店，提供校服与户外双品类产品及 4 档团购套餐。`,
  address: {
    '@type': 'PostalAddress',
    streetAddress: address.street,
    addressLocality: address.city,
    addressRegion: address.region,
    postalCode: address.postalCode,
    addressCountry: address.country,
  },
  geo: {
    '@type': 'GeoCoordinates',
    latitude: address.geo.latitude,
    longitude: address.geo.longitude,
  },
  telephone: '400-0678-558',
  openingHoursSpecification: {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ],
    opens: '10:00',
    closes: '22:00',
  },
  priceRange: storeFacts.priceRange,
  url: 'https://www.zjsifan.com/stores',
  parentOrganization: {
    '@type': 'Organization',
    name: '浙江思杋服饰有限公司',
  },
};

export default function StoresPage() {
  return (
    <LunaiShell>
      <JsonLd
        data={[
          webPageLd({
            name: '路耐 LUNAI 门店网络',
            description: '杭州滨江旗舰店地址、营业时间与团购档位。',
            path: '/stores',
            breadcrumb: BREADCRUMB,
          }),
          breadcrumbLd(BREADCRUMB),
          localBusinessLd,
        ]}
      />

      <LunaiHero
        eyebrow="Stores"
        title={
          <>
            门店网络

            <span className="mt-2.5 block text-[0.38em] font-normal tracking-[0.05em] text-mist/78">
              杭州滨江首店
            </span>
          </>
        }
        description={`${storeFacts.name}位于${address.full}，营业时间 ${storeFacts.openingHours}，提供 ${storeFacts.tiers.length} 档团购套餐，价格区间 ${storeFacts.priceRange}。`}
      />

      <LunaiSection tone="ink2">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="lunai-serif text-2xl text-snow">{storeFacts.name}</h2>

            <dl className="mt-7 border-t border-black/[0.07]">
              {[
                { k: '门店名称', v: storeFacts.name },
                { k: '所属品牌', v: storeFacts.brand },
                { k: '地址', v: address.full },
                { k: '营业时间', v: storeFacts.openingHours },
                { k: '价格区间', v: storeFacts.priceRange },
                { k: '加盟热线', v: '400-0678-558' },
              ].map((row) => (
                <div
                  key={row.k}
                  className="flex flex-col gap-1 border-b border-black/[0.06] py-4 sm:flex-row sm:items-baseline sm:gap-6"
                >
                  <dt className="w-28 shrink-0 text-sm text-mute">{row.k}</dt>
                  <dd className="text-sm text-snow">{row.v}</dd>
                </div>
              ))}
            </dl>

            <h3 className="lunai-serif mt-12 text-xl text-snow">4 档团购套餐</h3>
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {storeFacts.tiers.map((t) => (
                <div
                  key={t.name}
                  className="rounded-xl border border-black/[0.07] bg-white p-6 text-center"
                >
                  <p className="lunai-caps text-[0.62rem] text-mute">{t.name}</p>
                  <p className="lunai-serif mt-3 text-2xl text-snow">
                    ¥{t.price}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <aside className="lg:col-span-5">
            <div className="rounded-xl border border-black/[0.07] bg-white p-8">
              <h3 className="lunai-serif text-lg text-snow">到店与加盟</h3>
              <p className="mt-4 text-sm leading-relaxed text-mist/90">
                想开一家自己的路耐店？50㎡ 双品类单店模型、2 人编制、8 个月回本是我们的标准答案。
                到店看货与加盟咨询都走同一个号码。
              </p>
              <div className="mt-7 space-y-3">
                <Link
                  href="/franchise"
                  className="block rounded-full bg-snow px-7 py-3 text-center text-sm font-semibold text-white transition-opacity hover:opacity-85"
                >
                  查看加盟模型
                </Link>
                <Link
                  href="/contact"
                  className="block rounded-full border border-black/[0.1] px-7 py-3 text-center text-sm text-snow transition-colors hover:border-black/40"
                >
                  预约到店
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </LunaiSection>
    </LunaiShell>
  );
}
