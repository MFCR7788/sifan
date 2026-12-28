'use client';

import { useState, useEffect } from 'react';
import LunaiNav from '@/components/lunai/LunaiNav';
import LunaiFooter from '@/components/lunai/LunaiFooter';
import LazyImage from '@/components/LazyImage';

const isoCertificates = [
  {
    src: '/images/iso-quality.webp',
    alt: '质量管理体系认证证书',
    title: '质量管理体系认证证书'
  },
  {
    src: '/images/iso-environment.webp',
    alt: '环境管理体系认证证书',
    title: '环境管理体系认证证书'
  },
  {
    src: '/images/iso-ohs.webp',
    alt: '职业健康安全管理体系认证证书',
    title: '职业健康安全管理体系认证证书'
  },
];

// 所有资质图片（用于预览）
const qualificationImages = [
  { src: '/images/business-license-v2.webp', alt: '营业执照', title: '营业执照' },
  { src: '/images/franchise-license.webp', alt: '特许经营许可证', title: '特许经营许可证' },
  { src: '/images/national-high-tech-certificate.webp', alt: '国家高新企业证书', title: '国家高新企业证书' },
  { src: '/images/technology-sme.webp', alt: '科技型中小企业', title: '科技型中小企业' },
  { src: '/images/iso-quality.webp', alt: '质量管理体系认证证书', title: '质量管理体系认证证书' },
  { src: '/images/iso-environment.webp', alt: '环境管理体系认证证书', title: '环境管理体系认证证书' },
  { src: '/images/iso-ohs.webp', alt: '职业健康安全管理体系认证证书', title: '职业健康安全管理体系认证证书' },
  { src: '/images/value-added-telecom-license.webp', alt: '增值电信业务经营许可证', title: '增值电信业务经营许可证' },
];

/**
 * 资质证书卡片
 *
 * 关键：证件图片必须保持原始比例完整显示。
 * 两个坑：
 *  ① 容器用横版 aspect-[4/3] + 图片 w-full h-full，浏览器默认 object-fit: fill
 *     会把竖版证件硬拉成横版，画面严重变形；
 *  ② 营业执照原图拍摄时横持，像素是竖版画幅但内容横躺 90°，需旋转正过来。
 *
 * 现在：容器用固定高度（横竖证件都能在约束内取最优缩放），
 * 图片 object-contain 完整呈现，浅灰底衬托白色证件纸面。
 */
function CertCard({
  src,
  alt,
  title,
  desc,
  onClick,
}: {
  src: string;
  alt: string;
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <div
      className="group bg-gray-50 rounded-2xl overflow-hidden transition-all duration-300 hover:shadow-xl cursor-pointer"
      onClick={onClick}
    >
      <div className="h-[340px] md:h-[400px] bg-ink-2 flex items-center justify-center p-4 relative">
        <LazyImage
          src={src}
          alt={alt}
          fit="contain"
          className="h-full w-full"
        />
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors duration-300 pointer-events-none" />
      </div>
      <div className="p-6">
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
        <p className="text-sm text-gray-600 mt-2">{desc}</p>
      </div>
    </div>
  );
}

export default function QualificationsClient() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [selectedImage, setSelectedImage] = useState<{ src: string; alt: string; title: string } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % isoCertificates.length);
    }, 3000);

    return () => clearInterval(timer);
  }, []);

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % isoCertificates.length);
  };

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + isoCertificates.length) % isoCertificates.length);
  };

  return (
    <div className="min-h-screen bg-ink text-snow">
      <LunaiNav />

      {/* Hero Section */}
      <section className="py-24 md:py-32 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-5xl md:text-7xl lg:text-8xl font-semibold text-gray-900 tracking-tight">
            公司资质
          </h1>
          <p className="text-xl text-gray-600 mt-6">
            浙江思杋服饰有限公司
          </p>
        </div>
      </section>

      {/* Qualifications Section */}
      <section className="py-24 md:py-32 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <h2 className="text-4xl md:text-5xl font-semibold text-gray-900 tracking-tight">
            资质证书
          </h2>
          <p className="text-xl text-gray-600 mt-6">
            我们拥有完善的资质认证，为您提供可靠的服务保障
          </p>
        </div>

        <div className="max-w-6xl mx-auto mt-16">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {/* 资质卡片 1 */}
            <CertCard
              src="/images/business-license-v2.webp"
              alt="营业执照"
              title="营业执照"
              desc="合法经营资质"
              onClick={() => setSelectedImage(qualificationImages[0])}
            />

            {/* 资质卡片 2 */}
            <CertCard
              src="/images/franchise-license.webp"
              alt="特许经营许可证"
              title="特许经营许可证"
              desc="特许经营资质"
              onClick={() => setSelectedImage(qualificationImages[1])}
            />

            {/* 资质卡片 3 */}
            <CertCard
              src="/images/national-high-tech-certificate.webp"
              alt="国家高新企业证书"
              title="国家高新企业证书"
              desc="国家高新技术企业认证"
              onClick={() => setSelectedImage(qualificationImages[2])}
            />

            {/* 资质卡片 4 */}
            <CertCard
              src="/images/technology-sme.webp"
              alt="科技型中小企业"
              title="科技型中小企业"
              desc="科技创新企业认证"
              onClick={() => setSelectedImage(qualificationImages[3])}
            />

            {/* 资质卡片 5 —— ISO 体系证书轮播 */}
            <div
              className="group bg-gray-50 rounded-2xl overflow-hidden transition-all duration-300 hover:shadow-xl cursor-pointer"
              onClick={() => setSelectedImage(isoCertificates[currentSlide])}
            >
              <div className="relative h-[340px] md:h-[400px] bg-ink-2 flex items-center justify-center p-4">
                <LazyImage
                  src={isoCertificates[currentSlide].src}
                  alt={isoCertificates[currentSlide].alt}
                  fit="contain"
                  className="h-full w-full"
                />
                {/* 轮播控制按钮 */}
                <button
                  onClick={prevSlide}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-black/50 hover:bg-black/70 text-white rounded-full flex items-center justify-center transition-colors opacity-0 group-hover:opacity-100"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  onClick={nextSlide}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-black/50 hover:bg-black/70 text-white rounded-full flex items-center justify-center transition-colors opacity-0 group-hover:opacity-100"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
                {/* 轮播指示器 */}
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-2">
                  {isoCertificates.map((_, index) => (
                    <button
                      key={index}
                      onClick={() => setCurrentSlide(index)}
                      className={`w-2 h-2 rounded-full transition-colors ${
                        index === currentSlide ? 'bg-black' : 'bg-black/30'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="p-6">
                <h3 className="text-lg font-semibold text-gray-900">ISO质量体系认证</h3>
                <p className="text-sm text-gray-600 mt-2">{isoCertificates[currentSlide].title}</p>
              </div>
            </div>

            {/* 资质卡片 6 */}
            <CertCard
              src="/images/value-added-telecom-license.webp"
              alt="增值电信业务经营许可证"
              title="增值电信业务经营许可证"
              desc="电信业务经营资质"
              onClick={() => setSelectedImage(qualificationImages[7])}
            />
          </div>
        </div>
      </section>

      {/* Video Introduction Section */}
      <section className="py-24 md:py-32 px-4 bg-gray-50">
        <div className="max-w-6xl mx-auto text-center">
          <h2 className="text-4xl md:text-5xl font-semibold text-gray-900 tracking-tight">
            视频介绍
          </h2>
          <p className="text-xl text-gray-600 mt-6">
            了解我们的产品与服务
          </p>
        </div>

        <div className="max-w-6xl mx-auto mt-16">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* 视频卡片 1 */}
            <div className="bg-white rounded-2xl overflow-hidden shadow-sm">
              <div className="aspect-video bg-ink-2 border border-black/[0.07] flex items-center justify-center">
                <div className="text-gray-400 text-sm">公司介绍视频</div>
              </div>
              <div className="p-6">
                <h3 className="text-lg font-semibold text-gray-900">公司介绍</h3>
                <p className="text-sm text-gray-600 mt-2">了解浙江思杋服饰有限公司的发展历程与核心业务</p>
              </div>
            </div>

            {/* 视频卡片 2 */}
            <div className="bg-white rounded-2xl overflow-hidden shadow-sm">
              <div className="aspect-video bg-ink-2 border border-black/[0.07] flex items-center justify-center">
                <div className="text-gray-400 text-sm">产品展示视频</div>
              </div>
              <div className="p-6">
                <h3 className="text-lg font-semibold text-gray-900">产品展示</h3>
                <p className="text-sm text-gray-600 mt-2">全面展示我们的校服产品线与设计理念</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Image Preview Modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.92)' }}
          onClick={() => setSelectedImage(null)}
        >
          {/* 图片完整显示不裁切，标题移到图片下方，避免压住证件版面 */}
          <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col items-center gap-3">
            <div className="relative flex h-[78vh] w-full items-center justify-center">
              <LazyImage
                src={selectedImage.src}
                alt={selectedImage.alt}
                fill
                fit="contain"
                sizes="(max-width: 1024px) 100vw, 1024px"
                className="h-full w-full"
              />
              <button
                className="absolute right-2 top-2 z-10 w-10 h-10 bg-black/50 hover:bg-black/70 rounded-full flex items-center justify-center transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedImage(null);
                }}
              >
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="rounded-lg bg-black/70 px-4 py-2 text-sm text-white">
              {selectedImage.title}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <LunaiFooter />
    </div>
  );
}