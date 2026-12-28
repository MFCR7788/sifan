'use client';

import Reveal from './Reveal';
import SectionHeading from './Section';
import { milestones, businessMetrics, foundingDate } from '@/lib/facts';

export default function Timeline() {
  return (
    <section className="relative bg-ink py-24 md:py-32">
      <div className="mx-auto max-w-[1400px] px-6 sm:px-10 md:px-16">
        <SectionHeading
          index="02"
          eyebrow="Heritage"
          title={
            <>
              从{milestones[0].brand}、{milestones[1].brand}到路耐
              <span className="text-mist/85"> · {businessMetrics.brandYears} 年一条主品牌路</span>
            </>
          }
          description={`每一次升级都不是另起炉灶，而是把上一阶段跑通的能力沉淀进同一个主品牌。${foundingDate.factoryYear} 年起投产的自有三门工厂，是这条主品牌路并行的供应链起点。`}
        />

        <div className="mt-16">
          <ol className="space-y-12 md:space-y-0">
            {milestones.map((m, i) => (
              <Reveal
                as="li"
                key={m.year}
                delay={i * 130}
                className="relative pl-9 md:pl-0"
              >
                <div className="md:grid md:grid-cols-12 md:gap-8">
                  {/* 年份 */}
                  <div className="md:col-span-3 md:pr-8 md:text-right">
                    <div className="lunai-num lunai-serif break-keep text-[clamp(1.75rem,3.4vw,2.5rem)] leading-none text-gold-dim">
                      {m.year}
                    </div>
                    <div className="mt-2.5 text-sm tracking-[0.18em] text-snow/80">
                      {m.brand}
                    </div>
                    <div className="mt-1 text-xs text-mist/78">{m.theme}</div>
                    {m.now && (
                      <div className="mt-2.5 inline-flex items-center rounded-full border border-gold/45 px-2.5 py-1">
                        <span className="lunai-caps text-[0.56rem] leading-none text-gold-dim">
                          现属 · {m.now}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 节点轴线：竖向贯穿全部节点 */}
                  <div className="hidden md:col-span-1 md:block">
                    <div className="relative h-full w-full">
                      {/* 轴线 */}
                      <span
                        className="absolute left-1/2 top-2 bottom-[-3rem] w-px -translate-x-1/2 bg-gradient-to-b from-gold/55 via-gold/25 to-transparent"
                        aria-hidden="true"
                      />
                      {/* 节点 */}
                      <span className="absolute left-1/2 top-1 flex h-[15px] w-[15px] -translate-x-1/2 items-center justify-center">
                        <span className="absolute h-[15px] w-[15px] rounded-full border border-black/22" />
                        <span className="h-[5px] w-[5px] rounded-full bg-gold" />
                      </span>
                    </div>
                  </div>

                  {/* 内容 */}
                  <div className="md:col-span-8 md:pl-8">
                    <p className="max-w-2xl text-sm leading-relaxed text-mist/80 md:text-base md:leading-loose">
                      {m.desc}
                    </p>
                  </div>
                </div>
              </Reveal>
            ))}
          </ol>
        </div>

        <Reveal delay={200} className="mt-16">
          <div className="flex flex-col gap-4 border-l-2 border-black/22 bg-gold/[0.04] py-5 pl-6 md:flex-row md:items-center md:justify-between">
            <p className="lunai-serif text-lg text-snow md:text-xl">
              沿革 · 每一次升级都是能力的沉淀，不是另起炉灶
            </p>
            <span className="text-xs tracking-[0.22em] text-gold/90">
              {milestones[0].year} → {milestones[milestones.length - 1].year}
            </span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
