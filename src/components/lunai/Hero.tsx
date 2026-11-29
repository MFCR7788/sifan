'use client';

import Link from 'next/link';

/**
 * Hero：山高路远 · 一件路耐
 * 视觉策略（参考 nggaigc 的极简编辑排版）：
 * 纯白底、超大无衬线标题占满宽度、右上角序号与斜向箭头指示继续下滚。
 * 不使用位图与纹理，质感完全由排版与留白建立。
 */
export default function Hero() {
  return (
    <section className="relative bg-white">
      <div className="mx-auto max-w-[1440px] px-6 pb-16 pt-[104px] sm:px-10 md:px-12 md:pb-24 md:pt-[132px]">
        {/* 眉标 + 右上角序号指示 */}
        <div className="flex items-start justify-between gap-8">
          <p
            className="lunai-fade lunai-caps max-w-[46ch] text-[0.62rem] leading-relaxed text-mute"
            style={{ animationDelay: '100ms' }}
          >
            浙江思杋服饰有限公司
            <span className="mx-2 text-gold-dim">·</span>
            运营模式及公司简介 V2.1
          </p>

          <div
            className="lunai-fade flex shrink-0 items-start gap-4"
            style={{ animationDelay: '180ms' }}
          >
            <span className="lunai-num text-[clamp(2.5rem,5vw,3.75rem)] font-light leading-none text-snow">
              01
            </span>
            <span className="lunai-arrow-down mt-1 text-[clamp(2rem,4vw,3rem)] leading-none text-snow/70">
              ↘
            </span>
          </div>
        </div>

        {/* 超大标题 */}
        <h1
          className="lunai-fade lunai-display mt-10 text-[clamp(3.5rem,15.5vw,13.5rem)] text-snow md:mt-14"
          style={{ animationDelay: '240ms' }}
        >
          LUNAI
        </h1>

        <h2
          className="lunai-fade lunai-display break-keep mt-3 text-[clamp(1.85rem,5.4vw,4.5rem)] text-snow md:mt-5"
          style={{ animationDelay: '320ms' }}
        >
          山高路远
          <span className="mx-3 text-gold-dim md:mx-5">·</span>
          <span className="text-gold-dim">一件路耐</span>
        </h2>

        {/* 描述 */}
        <p
          className="lunai-fade mt-10 max-w-2xl text-base leading-relaxed text-mist md:mt-12 md:text-lg md:leading-loose"
          style={{ animationDelay: '420ms' }}
        >
          一个主品牌，两条产品系列，六大运营模块，一个可复制的单店模型。
          <br className="hidden md:block" />
          路耐把校服与户外两段积累合并到同一品牌资产之下，
          对外统一识别、统一商标、统一话术。
        </p>

        {/* 行动按钮 */}
        <div
          className="lunai-fade mt-12 flex flex-col gap-3 sm:flex-row sm:items-center"
          style={{ animationDelay: '520ms' }}
        >
          <Link
            href="/franchise"
            className="group inline-flex items-center justify-center gap-3 rounded-full bg-snow px-9 py-4 text-sm font-medium tracking-wide text-white transition-opacity duration-300 hover:opacity-85"
          >
            查看单店模型
            <span className="lunai-arrow">↗</span>
          </Link>
          <Link
            href="/about"
            className="inline-flex items-center justify-center rounded-full border border-black/[0.1] px-9 py-4 text-sm tracking-wide text-snow transition-colors duration-300 hover:border-black/40"
          >
            了解路耐
          </Link>
        </div>

        {/* 底部双赛道 */}
        <div
          className="lunai-fade mt-20 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-black/[0.08] bg-black/[0.035] sm:grid-cols-2 md:mt-28"
          style={{ animationDelay: '640ms' }}
        >
          {[
            { tag: 'LUNAI JUNIOR', cn: '路耐少年', desc: '校服里外，一身讲究', link: '/solution' },
            { tag: 'LUNAI OUTDOOR', cn: '路耐户外', desc: '山系通勤，专业户外国货', link: '/solution' },
          ].map((item) => (
            <Link
              key={item.tag}
              href={item.link}
              className="group bg-white px-7 py-7 transition-colors duration-300 hover:bg-ink-2 md:px-9 md:py-8"
            >
              <div className="flex items-baseline justify-between gap-4">
                <span className="lunai-caps text-[0.62rem] text-mute">{item.tag}</span>
                <span className="lunai-arrow text-base text-mute transition-colors group-hover:text-snow">
                  ↗
                </span>
              </div>
              <p className="lunai-display mt-4 text-[1.75rem] text-snow md:text-[2rem]">
                {item.cn}
              </p>
              <p className="mt-2 text-sm text-mist">{item.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
