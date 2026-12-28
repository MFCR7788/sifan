'use client';

import Link from 'next/link';
import LunaiShell from '@/components/lunai/LunaiShell';
import Reveal from '@/components/lunai/Reveal';

/**
 * 操作手册（公开版）
 * 内容源：企业微信智能文档《新零售V3操作手册》，110 个页面 / 41 张表格 / 454 张截图
 * 截图中的手机号、身份证号、固定电话已全部打码处理，可对外发布。
 *
 * 排版对齐官网其他页面：容器 mx-auto max-w-[1400px] px-6 sm:px-10 md:px-16
 */

const chapters = [
  {
    no: '01',
    title: '系统概览',
    desc: '产品定位、系统特点、功能清单与技术架构（后端 Spring Boot 3.4.8 + Vue3 + uni-app + MySQL 8.0 + Redis）。',
    items: ['系统介绍', '功能清单', '系统架构图'],
  },
  {
    no: '02',
    title: '合伙人操作指南',
    desc: '平台方视角：拓展品牌总部、配置套餐与权限、部署前必备参数（支付 / 存储 / 微信 / 短信 / 配送）。',
    items: [
      '合伙人介绍', '系统使用前必备参数', '1：支付配置', '2：存储配置',
      '微信参数配置', '短信配置', '配送设置', '系统信息配置',
      '如何添加管理品牌商户总部', '合伙人员工账号', '操作日志',
    ],
  },
  {
    no: '03',
    title: '商户总部操作手册',
    desc: '品牌方视角：总部基础信息、支付与地图配置、小程序发布、门店建档、分账与收银员管理。',
    items: [
      '使用前必配置参数', '消息配置', '总部支付配置', '地图api配置',
      '小程序商城授权和隐私', '小程序新版发布', '总部添加门店',
      '总部给门店分账配置', '总部给门店添加收银员',
    ],
  },
  {
    no: '04',
    title: '常用营运功能',
    desc: '商品档案、价签模板、会员体系与积分、优惠券、门店收银与小票、负库存销售。',
    items: [
      '商品档案', '收银机副屏广告', '商品价签模版和打印', '会员注册与管理',
      '会员充值活动', '如何使用会员价', '积分规则', '如何使用优惠券',
      '门店收银设置', '收银小票模版', '负库存销售',
    ],
  },
  {
    no: '05',
    title: '进销存使用',
    desc: '批次核算、要货申请、配送出入库与差异单、采购与供货商、调拨、盘点与库存查询。',
    items: [
      '批次核算', '配送', '要货申请单', '配送出库单', '配送收货单', '配送差异单',
      '要货汇总清单', '采购', '供货商管理', '采购管理', '库存', '调拨作业',
      '快速盘点', '库存查询', '批次库存查询', '其他入库单', '到货入库单',
      '其他出库单', '报损出库单', '出入库记录',
    ],
  },
  {
    no: '06',
    title: '财务',
    desc: '供货商结算与对账、购销结算、付款单与结算补差、门店结算单与收款单、分账中台。',
    items: [
      '供货商结算', '供货商对账单', '购销供货商结算', '付款单',
      '结算补差单', '门店结算', '门店结算单', '收款单', '分账中台',
    ],
  },
  {
    no: '07',
    title: '商城使用',
    desc: '小程序商城参数、商城装修、同城配送、快递发货、门店自提、统一发货、征订活动与售后。',
    items: [
      '使用商城前配置商城参数', '商城装修', '同城配送', '快递发货',
      '门店自提', '统一发货', '征订活动', '用户申请售后',
    ],
  },
  {
    no: '08',
    title: '营销功能',
    desc: '促销单、限时特价与折扣、满额立减、注册有礼、积分抵现、超值预售与抖音团购。',
    items: [
      '促销单', '限时特价与限时折扣', '满额立减', '注册有礼',
      '积分抵现', '超值预售', '抖音团购',
    ],
  },
  {
    no: '09',
    title: '数据报表',
    desc: '门店销售与支付汇总、分类与商品销售汇总、商品销售流水，以及负库存 / 零库存 / 滞销报表。',
    items: [
      '门店销售汇总', '门店支付汇总', '分类销售汇总', '商品销售汇总',
      '商品销售流水报表', '负库存商品报表', '零库存商品报表', '滞销商品报表',
    ],
  },
  {
    no: '10',
    title: '行业方案与硬件',
    desc: '智慧校服行业方案（学校建档 → 区域仓 → 校园商城码 → 家长下单 → 区域仓发货）与 AI 硬件设置。',
    items: ['智慧校服', 'AI硬件设置'],
  },
  {
    no: '11',
    title: '系统常用问题',
    desc: '打印机驱动安装等常见问题处理。',
    items: ['打印机驱动安装'],
  },
];

export default function ManualClient() {
  return (
    <LunaiShell>
      {/* 页头 —— 容器与官网其他页面一致 */}
      <section className="py-20 md:py-28">
        <div className="mx-auto max-w-[1400px] px-6 sm:px-10 md:px-16">
          <div className="scroll-mt-28">
            <div className="flex items-center gap-4">
              <span className="lunai-caps text-[0.62rem] text-mute">操作手册 · 公开版</span>
            </div>
            <h1 className="lunai-display break-keep mt-6 max-w-[14ch] text-[clamp(2.2rem,5.4vw,4rem)] text-snow md:max-w-none">
              新零售 3.0 系统操作手册
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-mist/85 md:text-lg">
              110 个操作页面 · 41 张业务表格 · 454 张真实后台截图。 截图取自真实运行环境并带红框与箭头标注，可直接对照操作。
              文中出现的手机号、身份证号与固定电话均已打码处理。
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <a
                href="/manual/index.html"
                target="_blank"
                rel="noopener noreferrer"
                className="lunai-cta inline-flex items-center gap-2 rounded-full bg-snow px-8 py-3.5 text-sm font-medium text-ink transition-[filter] hover:brightness-105"
              >
                <span>打开完整手册</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                  <path d="M7 17L17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
              <Link
                href="/contact"
                className="lunai-cta inline-flex items-center gap-2 rounded-full border border-ink-4 px-8 py-3.5 text-sm font-medium text-snow transition-colors hover:border-gold hover:text-gold-dim"
              >
                <span>需要实施支持</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 统计条 */}
      <section className="border-y border-ink-4">
        <div className="mx-auto max-w-[1400px] px-6 py-10 sm:px-10 md:px-16">
          <div className="grid grid-cols-2 gap-px md:grid-cols-4">
            {[
              { k: '110', v: '操作页面' },
              { k: '41', v: '业务表格' },
              { k: '454', v: '界面截图' },
              { k: '11', v: '功能章节' },
            ].map((s, i) => (
              <Reveal key={s.k} delay={60 + i * 40}>
                <div className="text-center">
                  <div className="lunai-display text-[clamp(2rem,4vw,3rem)] text-gold-dim">{s.k}</div>
                  <div className="mt-1 text-xs tracking-wide text-mist">{s.v}</div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 章节 */}
      <section className="py-20 md:py-28">
        <div className="mx-auto max-w-[1400px] px-6 sm:px-10 md:px-16">
          <Reveal>
            <div className="lunai-caps mb-12 text-[0.62rem] text-mute">目录</div>
          </Reveal>

          <div className="space-y-px">
            {chapters.map((c, i) => (
              <Reveal key={c.no} delay={40 + i * 30}>
                <div className="group grid gap-4 border-t border-ink-4 py-8 md:grid-cols-[88px_1fr] md:gap-10">
                  <div className="lunai-display text-[2.4rem] leading-none text-ink-4 transition-colors group-hover:text-gold-dim">
                    {c.no}
                  </div>
                  <div>
                    <h2 className="text-xl font-medium text-snow md:text-2xl">{c.title}</h2>
                    <p className="mt-2 max-w-3xl text-sm leading-relaxed text-mist/85">{c.desc}</p>
                    <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
                      {c.items.map((it) => (
                        <li key={it} className="text-[0.78rem] text-mist/70">
                          <span className="mr-1.5 text-gold-dim">·</span>
                          {it}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal>
            <div className="mt-16 flex flex-col items-start gap-4 border-t border-ink-4 pt-12 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-xl text-sm leading-relaxed text-mist/80">
                手册在线阅读需加载约 116 MB 截图资源，建议在 Wi-Fi 环境下打开。
                需要离线版本或针对贵司业务定制的操作手册，请与我们联系。
              </p>
              <a
                href="/manual/index.html"
                target="_blank"
                rel="noopener noreferrer"
                className="lunai-cta inline-flex shrink-0 items-center gap-2 rounded-full bg-gold px-8 py-3.5 text-sm font-medium text-on-gold transition-[filter] hover:brightness-105"
              >
                <span>开始阅读</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                  <path d="M7 17L17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
            </div>
          </Reveal>
        </div>
      </section>
    </LunaiShell>
  );
}
