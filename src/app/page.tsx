import type { Metadata } from 'next';
import { JsonLd } from '@/components/seo/JsonLd';
import { modules, storeFacts } from '@/lib/facts';
import HomeClient from './home-client';

export const metadata: Metadata = {
  title: '路耐 LUNAI · 校服与户外双品类 | 山高路远·一件路耐',
  description:
    '浙江思杋服饰有限公司旗下「路耐 LUNAI」主品牌，下设路耐少年（校服）与路耐户外（冲锋衣、鹅绒服）两条产品系列。自有源头工厂、50㎡ 双品类单店模型、8 个月回本。加盟热线 400-0678-558。',
  alternates: { canonical: 'https://www.zjsifan.com' },
  openGraph: {
    title: '路耐 LUNAI · 校服与户外双品类',
    description:
      '一个主品牌，两条产品系列，六大运营模块，一个可复制的单店模型。',
    url: 'https://www.zjsifan.com',
    siteName: '路耐 LUNAI',
    locale: 'zh_CN',
    type: 'website',
  },
};

export default function Home() {
  return (
    <>
      {/* 首页 Schema：WebPage + 六大模块 ItemList + 门店 LocalBusiness */}
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: '路耐 LUNAI',
            description:
              '浙江思杋服饰有限公司旗下「路耐 LUNAI」主品牌，校服与户外双品类，自有源头工厂与数字化系统，加盟热线 400-0678-558。',
            url: 'https://www.zjsifan.com',
            inLanguage: 'zh-CN',
          },
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: '路耐 LUNAI 六大运营模块',
            itemListElement: modules.map((m, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: m.name,
              description: m.desc,
              url: `https://www.zjsifan.com${m.href}`,
            })),
          },
          {
            '@context': 'https://schema.org',
            '@type': 'Store',
            name: storeFacts.name,
            brand: { '@type': 'Brand', name: storeFacts.brand },
            address: {
              '@type': 'PostalAddress',
              streetAddress: '滨康路188号春风集团6幢1楼',
              addressLocality: '杭州市',
              addressRegion: '浙江省',
              postalCode: '310052',
              addressCountry: 'CN',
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
          },
        ]}
      />
      <HomeClient />
    </>
  );
}
