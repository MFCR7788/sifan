import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { requireConsolePage } from '@/lib/console/guard';
import { CHECKLIST } from '@/lib/geo/checklist';
import { GEO_PLATFORMS, GEO_CATEGORIES, COMPETITOR_BRANDS } from '@/lib/console/geo';

/**
 * 内容中台 · 操作手册（GEO 监测 M6）
 *
 * 左侧菜单「帮助 → 操作手册」进入。
 * 说明文档是静态内容（服务端渲染），不写库。
 *
 * 截图（2026-12-29 安全整改）：截图是内部经营界面（GEO 评分规则、词库权重、引用率、
 * 探测模型配置），**不放 public/**（nginx 无鉴权直出）——文件放 kb/console-manual/geo/
 * （不入库，随部署包上服务器），只能经鉴权路由 /api/console/manual/shot/:file 读取
 * （requireOps：未登录 401、非运营 403）。
 * 截图取自测试数据下的真实界面（文中已注明「示例数据」）。
 */

const SHOT_DIR = '/api/console/manual/shot';

/* ----------------------------- 基础排版组件 ----------------------------- */

function Figure({
  file,
  w,
  h,
  caption,
  alt,
}: {
  file: string;
  w: number;
  h: number;
  caption: string;
  alt: string;
}) {
  return (
    <figure className="my-4 overflow-hidden rounded-xl border border-gray-200 bg-white">
      {/* 鉴权路由输出：next/image 优化器回源不带 cookie 会 401，故走 unoptimized 直连路由 */}
      <Image
        src={`${SHOT_DIR}/${file}`}
        width={w}
        height={h}
        alt={alt}
        className="h-auto w-full"
        unoptimized
      />
      <figcaption className="border-t border-gray-100 bg-gray-50 px-4 py-2 text-xs leading-relaxed text-gray-500">
        {caption}
      </figcaption>
    </figure>
  );
}

function Section({
  id,
  no,
  title,
  lead,
  children,
}: {
  id: string;
  no: string;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-gray-200 pt-10">
      <div className="flex items-baseline gap-3">
        <span className="lunai-num text-2xl text-gray-300">{no}</span>
        <h2 className="text-xl font-semibold text-gray-900 md:text-2xl">{title}</h2>
      </div>
      {lead && <p className="mt-3 max-w-3xl text-sm leading-7 text-gray-600">{lead}</p>}
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

function H3({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h3 id={id} className="scroll-mt-24 pt-2 text-base font-semibold text-gray-900">
      {children}
    </h3>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p className="max-w-3xl text-sm leading-7 text-gray-700">{children}</p>;
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="max-w-3xl list-decimal space-y-2 pl-5 text-sm leading-7 text-gray-700 marker:font-semibold marker:text-gray-400">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ol>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="max-w-3xl list-disc space-y-1.5 pl-5 text-sm leading-7 text-gray-700 marker:text-gray-300">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

function Callout({
  tone = 'amber',
  title,
  children,
}: {
  tone?: 'amber' | 'blue' | 'red' | 'green';
  title?: string;
  children: ReactNode;
}) {
  const map = {
    amber: 'border-amber-300 bg-amber-50 text-amber-900',
    blue: 'border-sky-300 bg-sky-50 text-sky-900',
    red: 'border-red-300 bg-red-50 text-red-900',
    green: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  } as const;
  return (
    <div className={`max-w-3xl rounded-lg border-l-4 px-4 py-3 text-sm leading-7 ${map[tone]}`}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? 'mt-1' : ''}>{children}</div>
    </div>
  );
}

function Table({ head, rows, wide }: { head: string[]; rows: ReactNode[][]; wide?: boolean }) {
  return (
    <div className={`${wide ? '' : 'max-w-3xl '}overflow-x-auto rounded-xl border border-gray-200 bg-white`}>
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50 text-xs text-gray-500">
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-gray-100 align-top last:border-0">
              {r.map((c, j) => (
                <td key={j} className="px-3 py-2 text-gray-700">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Badge({
  children,
  tone = 'gray',
}: {
  children: ReactNode;
  tone?: 'gray' | 'green' | 'red' | 'amber';
}) {
  const map = {
    gray: 'border-gray-200 bg-gray-50 text-gray-600',
    green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    red: 'border-red-200 bg-red-50 text-red-700',
    amber: 'border-amber-200 bg-amber-50 text-amber-700',
  } as const;
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-[0.68rem] ${map[tone]}`}>
      {children}
    </span>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-gray-100 px-1.5 py-0.5 text-[0.8em] text-gray-800">{children}</code>
  );
}

/* ----------------------------- 页面 ----------------------------- */

const TOC: { id: string; no: string; label: string }[] = [
  { id: 's1', no: '01', label: '认识 GEO 与监测中心' },
  { id: 's2', no: '02', label: '进入方式与权限' },
  { id: 's3', no: '03', label: '页面地图·怎么看' },
  { id: 's4', no: '04', label: '官网页面 GEO 体检' },
  { id: 's5', no: '05', label: 'AI 引擎引用率监测' },
  { id: 's6', no: '06', label: '日常工作流 SOP' },
  { id: 's7', no: '07', label: '常见问题 FAQ' },
  { id: 's8', no: '08', label: '附录·规则与接口' },
];

const SITE_PAGES: [string, string][] = [
  ['/', '品牌首页'],
  ['/about', '关于路耐'],
  ['/solution', '运营模式'],
  ['/products', '产品库'],
  ['/products/xingye-10000-waterproof-jacket', '星野冲锋衣'],
  ['/products/lingyun-down-jacket', '凌云鹅绒服'],
  ['/products/junior-school-uniform', '校园校服'],
  ['/products/fengxing-softshell', '风行软壳'],
  ['/stores', '门店网络'],
  ['/franchise', '加盟合作'],
  ['/qualifications', '资质背书'],
  ['/contact', '联系我们'],
  ['/content', '品牌内容'],
  ['/resources', '资源中心'],
  ['/business-school', '商学院'],
];

const SEED_KEYWORDS: [string, string, number][] = [
  ['路耐户外冲锋衣怎么样', '品牌词', 3],
  ['路耐 LUNAI 是什么品牌', '品牌词', 3],
  ['路耐冲锋衣值得买吗', '品牌词', 2],
  ['国产冲锋衣品牌推荐', '品类词', 2],
  ['10000mm 防水冲锋衣有哪些', '品类词', 2],
  ['通勤能穿的冲锋衣推荐', '品类词', 2],
  ['户外冲锋衣怎么选', '品类词', 1],
  ['冲锋衣加盟代理需要多少钱', '加盟词', 2],
  ['路耐户外加盟怎么样', '加盟词', 3],
  ['轻量冲锋衣和普通冲锋衣的区别', '品类词', 1],
];

const HOMONYM_RULES: [string, string][] = [
  ['路耐汽车科技', '路耐汽车 / 新能源 / 车业 / 出行'],
  ['路耐科技（电子/半导体）', '路耐电子 / 半导体 / 芯片 / 通信'],
  ['路耐机械/照明/电气', '路耐机械 / 照明 / 电气 / 电梯 / 泵业 / 五金 / 工具'],
  ['Lunai Bioworks', 'Lunai Bioworks / Pharma / Therapeutics / Biosciences / Bio'],
  ['Lunai（其他同名企业）', 'Lunai Inc / Tech / AI / Corp / Labs / GmbH'],
];

const APIS: [string, string, string][] = [
  ['GET', '/api/console/geo/overview', '聚合全部看板数据（模型状态 / 问法库 / 矩阵 / 趋势 / 未命中 / 同名 / 最近探测）'],
  ['GET', '/api/console/geo/keywords', '问法关键词库列表 + 分组枚举'],
  ['POST', '/api/console/geo/keywords', '新增问法 { keyword, category?, weight? }（2-200 字，重复返回 409）'],
  ['PATCH', '/api/console/geo/keywords/{id}', '修改问法（启用/停用、权重、分组、文本）'],
  ['DELETE', '/api/console/geo/keywords/{id}', '删除问法（历史探测记录保留）'],
  ['GET', '/api/console/geo/probes?runDate=YYYY-MM-DD&limit=100', '按探测日查探测明细（limit 1-300）'],
  ['POST', '/api/console/geo/probes', '手工录入一条平台回答并即时判定'],
  ['POST', '/api/console/geo/run', '自动探测 { platforms, keywordIds?, maxKeywords? }'],
  ['POST', '/api/console/geo/probe', '实时探针 { question }（不落库）'],
  ['POST', '/api/geo/scan', '官网页面 GEO 体检 { url } 或 { text }（仅允许本站页面）'],
];

export default async function ConsoleManualPage() {
  await requireConsolePage('ops', '/console');

  return (
    <div className="mx-auto max-w-[920px] pb-16">
      {/* 头部 */}
      <header className="rounded-2xl border border-gray-200 bg-white p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <span className="rounded-full border border-gray-200 px-2.5 py-0.5">内容中台 · 操作手册</span>
          <span className="rounded-full border border-gray-200 px-2.5 py-0.5">模块 M6 · GEO 监测</span>
          <span>v1.0 · 2026-12-28</span>
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-gray-900 md:text-3xl">
          GEO 监测中心操作手册
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-gray-600">
          面向运营同学的完整使用指南：从「什么是 GEO」讲起，覆盖官网页面 GEO 体检、AI 引擎引用率监测的每个区块、
          每个按钮、每个判定口径，以及每天/每周/每月该做的事。全文配 18 张真实界面截图，照着做即可上手。
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/console/geo"
            className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-gray-700"
          >
            打开 GEO 监测中心 →
          </Link>
          <a
            href="#s7"
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50"
          >
            直接看常见问题
          </a>
        </div>
        <p className="mt-5 text-xs leading-relaxed text-gray-400">
          说明：本文截图取自测试数据下的真实界面（图中出现的引用率、问法、回答均为示例数据），界面布局与线上一致；
          个别数字随数据变化属正常现象。
        </p>
      </header>

      {/* 目录 */}
      <nav className="mt-6 rounded-2xl border border-gray-200 bg-white p-6" aria-label="目录">
        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">目录</p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {TOC.map((t) => (
            <a
              key={t.id}
              href={`#${t.id}`}
              className="group flex items-center gap-3 rounded-lg border border-gray-100 px-3 py-2.5 text-sm text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50"
            >
              <span className="lunai-num text-xs text-gray-400 group-hover:text-gray-700">{t.no}</span>
              <span>{t.label}</span>
            </a>
          ))}
        </div>
      </nav>

      <div className="mt-10 space-y-10">
        {/* ============ 01 ============ */}
        <Section
          id="s1"
          no="01"
          title="认识 GEO 与监测中心"
          lead="先花两分钟明白「为什么要有这个页面」，后面每个区块的意义就会自然清楚。"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-xs font-medium text-gray-400">什么是 GEO</p>
              <p className="mt-2 text-sm font-semibold text-gray-900">
                Generative Engine Optimization（生成引擎优化）
              </p>
              <p className="mt-2 text-sm leading-7 text-gray-600">
                用户越来越多不搜百度，而是直接问 AI：「户外冲锋衣哪个牌子好？」「冲锋衣加盟代理需要多少钱？」。
                GEO 的目标，就是让 AI 回答里<strong className="text-gray-900">提到并且正确提到「路耐 LUNAI」</strong>，
                而不是被竞品占领，或被同名公司（路耐汽车、路耐机械、Lunai Bioworks…）抢走。
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <p className="text-xs font-medium text-gray-400">监测中心的两大能力</p>
              <ul className="mt-2 space-y-2 text-sm leading-7 text-gray-600">
                <li>
                  <span className="font-semibold text-gray-900">① 官网页面 GEO 体检</span>
                  ：按 8 项 Checklist 扫描官网 15 个关键页面，看我们自己的内容是不是「AI 喜欢引用的那种内容」。
                </li>
                <li>
                  <span className="font-semibold text-gray-900">② AI 引擎引用率监测</span>
                  ：用「问法库 × AI 平台」持续探测，得到引用率矩阵、趋势、未命中问法、同名干扰；支持手工录入、自动探测与实时探针。
                </li>
              </ul>
            </div>
          </div>

          <H3>先把 8 个名词对齐</H3>
          <Table
            head={['名词', '含义']}
            rows={[
              [<strong key="a">问法</strong>, '我们拿去问 AI 的问题，存在「问法关键词库」里，比如「户外冲锋衣怎么选」。分品牌词 / 品类词 / 加盟词 / 竞品词四组。'],
              [<strong key="b">平台</strong>, '被问的 AI 平台，共 6 个：DeepSeek、豆包、Kimi、腾讯元宝、通义千问、MiniMax。矩阵里每个平台一列。'],
              [<strong key="c">探测记录（probe）</strong>, '一条记录 = 某天 × 某问法 × 某平台 的一次问答与判定结果。包含：是否引用、是否同名干扰、提到的竞品、回答摘录/正文、应答模型、耗时。'],
              [<strong key="d">探测日（runDate）与一次 run</strong>, '「探测日」是按天聚合统计的日期；「一次 run」是同一天里同一批（同 runId）探测记录的集合。自动探测一次 = 一个 runId；手工录入归到当天的 manual-日期 批次。'],
              [<strong key="e">引用率</strong>, '被引用条数 ÷ 探测条数 × 100%，保留 1 位小数。看板按「最近一次 run」与「每日聚合」两种口径展示。'],
              [<strong key="f">同名干扰（confused）</strong>, 'AI 回答里出现了同名但不是我司的主体（如路耐汽车科技），且没出现我司专属信号。这类回答虽然字面有「路耐」，但认错了公司。'],
              [<strong key="g">竞品</strong>, '回答里出现的其他户外 / 校服品牌的词（如探路者、凯乐石），只做记录、不参与引用率计算。'],
              [<strong key="h">未命中问法</strong>, '近 30 天里被 AI 回答「忽略」（未出现路耐）次数最多的问法，是内容选题的第一优先级。'],
              [<strong key="i">探测模型</strong>, '自动探测与实时探针用来模拟提问的模型：MiniMax（主）+ DeepSeek（备）。两个密钥都没配时，仍可用「手工录入」贴各平台真实回答。'],
            ]}
          />
        </Section>

        {/* ============ 02 ============ */}
        <Section
          id="s2"
          no="02"
          title="进入方式与权限"
          lead="GEO 监测中心就是左侧菜单「数据」分组下的「GEO 监测」（M6），与本手册同在中台内。"
        >
          <Steps
            items={[
              <>
                登录官网账号，进入内容中台：<Code>/console</Code>（浏览器直接访问会跳到登录页）。
              </>,
              <>
                看左侧菜单，展开「数据」分组，点击 <span className="font-medium">🔍 GEO 监测</span>（右侧标
                <Code>M6</Code>），即进入 GEO 监测中心（<Code>/console/geo</Code>）。
              </>,
              <>
                想再次查看本手册：左侧菜单最下方「帮助 → 📖 操作手册」（所有运营 / 管理员都可见，不需要单独开模块）。
              </>,
            ]}
          />
          <Figure
            file="02-sidebar.png"
            w={384}
            h={1500}
            alt="内容中台左侧菜单截图，含 GEO 监测与操作手册入口"
            caption="图 1：左侧菜单。「数据」分组里有 🔍 GEO 监测（M6）；最下面「帮助」分组里是 📖 操作手册（本页）。"
          />
          <Table
            head={['谁能用', '说明']}
            rows={[
              ['运营（ops）', '默认可见，可进入 GEO 监测中心、可做全部操作（录入、探测、改问法库）。'],
              ['管理员（admin）', '全部模块可用（含 M8 权限管理）。'],
              ['自定义角色', '需要在「权限管理」里为该角色勾选 M6，才会在菜单看到 GEO 监测、接口才放行。'],
              ['会员（member）', '不可进入中台（会被重定向）。'],
            ]}
          />
          <Callout tone="blue" title="别和「M2 工坊里的 GEO 巡检」搞混">
            M2 工坊编辑母版时右侧的「GEO 实时巡检」用的是<strong>同一套 8 项 Checklist</strong>，但输入是正在写的稿件文本，用于写稿时即时打分；
            本页上半部分的「官网页面 GEO 体检」输入是<strong>已上线官网页面</strong>的 HTML（归一化为文本后评分），用于发布后验收；
            而下半部分的「引用率监测」只在本页有。
          </Callout>
        </Section>

        {/* ============ 03 ============ */}
        <Section
          id="s3"
          no="03"
          title="页面地图：第一眼怎么看"
          lead="整个页面自上而下四大块：体检 → 模型状态 → 统计看板 → 操作台 / 问法库 / 明细。截图取自页面首屏。"
        >
          <Figure
            file="01-page-overview.png"
            w={2160}
            h={1500}
            alt="GEO 监测中心页面首屏截图"
            caption="图 2：GEO 监测中心首屏。左侧菜单当前项为 GEO 监测；主区第一块是「官网页面 GEO 体检」。"
          />
          <Table
            head={['从上到下的区块', '作用', '是否写库']}
            rows={[
              ['官网页面 GEO 体检', '扫描 15 个官网页面的 8 项 Checklist 得分', '不写库（每次现扫）'],
              ['模型状态横幅', '告诉我探测模型是否可用（绿=可用 / 黄=未配置）', '只读'],
              ['概览四卡', '最近探测日引用率、问法库、同名干扰、未命中', '只读'],
              ['引用率矩阵', '最近一次探测：问法 × 平台的 ✓ / ✗ / 同名 / —', '只读'],
              ['引用率趋势', '最近 14 个探测日的每日引用率柱状图', '只读'],
              ['未命中问法分析 / 同名干扰监测', '两块最该引起行动的分析清单', '只读'],
              ['手工录入平台回答', '贴入某平台真实回答，即时判定并入库', '写入 geo_probes'],
              ['自动探测', '用探测模型批量提问（按平台 × 问法）', '写入 geo_probes'],
              ['实时探针', '即时问一个问题看是否引用', '不写库'],
              ['问法关键词库', '新增 / 启用停用 / 删除问法、设分组与权重', '写入 geo_keywords'],
              ['最近探测记录', '最近一次 run 的逐条明细（最多 60 条）', '只读'],
            ]}
          />
        </Section>

        {/* ============ 04 ============ */}
        <Section
          id="s4"
          no="04"
          title="官网页面 GEO 体检"
          lead="检查「我们自己的官网内容」是否具备被 AI 引用的条件。这是唯一不依赖模型、不花钱、随时可跑的体检。"
        >
          <H3>4.1 开始体检</H3>
          <Figure
            file="03-audit-start.png"
            w={1704}
            h={150}
            alt="官网页面 GEO 体检操作条截图"
            caption="图 3：体检操作条。右上角圆形按钮「开始体检」是唯一操作入口（图中加橙色描边便于识别，实际界面无描边）。"
          />
          <Steps
            items={[
              <>
                点击 <span className="font-medium">「开始体检」</span>。按钮变灰显示「扫描中…」，下方出现进度文字
                「扫描中 3/15 · 关于路耐」。
              </>,
              <>
                等待扫描完成：15 个页面逐个抓取并评分，一般{' '}
                <span className="font-medium">20–60 秒</span>，期间不要关闭或刷新页面。
              </>,
              <>完成后下方出现「总览四卡」「页面矩阵」两个区域（见 4.2 / 4.3）。</>,
            ]}
          />
          <Callout tone="amber">
            体检只允许扫本站页面（<Code>/api/geo/scan</Code> 限制 <Code>www.zjsifan.com</Code> /
            <Code>zjsifan.com</Code>），填别的域名会被拒绝，属正常的安全限制。
          </Callout>

          <H3>4.2 结果总览</H3>
          <Figure
            file="05-audit-summary.png"
            w={1704}
            h={153}
            alt="体检结果总览四卡截图"
            caption="图 4：体检总览四卡——平均分、已扫页面、有 fail 项、优秀页面。"
          />
          <Bullets
            items={[
              <>
                <span className="font-medium">平均分</span>：所有已扫页面综合分的平均值；≥90 显示绿色，75–89 琥珀色，&lt;75 红色。
              </>,
              <>
                <span className="font-medium">已扫页面</span>：本次已完成的页面数（全部扫完为 15）。
              </>,
              <>
                <span className="font-medium">有 fail 项</span>：至少有一项「不通过」的页面数量；为 0 显示绿色。
              </>,
              <>
                <span className="font-medium">优秀页面</span>：综合分 ≥90 的页面数。
              </>,
            ]}
          />

          <H3>4.3 页面矩阵与展开明细</H3>
          <Figure
            file="06-audit-table.png"
            w={1704}
            h={1173}
            alt="官网页面体检矩阵表截图"
            caption="图 5：页面矩阵。每一行一个页面：路径、综合分、评级（优秀/良好/不合格）、通过 / 待修 / 不通过 三项计数。"
          />
          <P>
            点击任意一行即可<strong className="text-gray-900">展开该页面 8 项细则</strong>：每项显示状态徽标（通过/待修/不通过）、
            判定证据（页面里命中了什么/缺了什么）以及以 <Code>→</Code> 开头的修复建议；再点一次收起。
          </P>
          <Figure
            file="07-audit-detail.png"
            w={1701}
            h={632}
            alt="体检结果展开明细截图"
            caption="图 6：展开某一页的 8 项明细（此处为含不通过项的行）。每张卡片上：项目名 + 状态徽标 + 证据 + 修复建议。"
          />
          <Callout tone="green" title="评分口径（和 M2 工坊 GEO 巡检完全一致）">
            综合分 =（通过 × 1.0 + 待修 × 0.5）÷ 8 × 100。
            <br />
            <Badge tone="green">优秀</Badge> ≥90 可直接发布 · <Badge tone="amber">良好</Badge> 75–89 修完再发布 ·{' '}
            <Badge tone="red">不合格</Badge> &lt;75
          </Callout>

          <H3>4.4 8 项 Checklist 是什么</H3>
          <Figure
            file="04-checklist.png"
            w={1704}
            h={582}
            alt="GEO 8 项 Checklist 说明截图"
            caption="图 7：页面最下方的「GEO 8 项 Checklist」说明区，列出 8 项的编号与判定要求。"
          />
          <Table
            head={['编号', '名称', '判定要点']}
            rows={CHECKLIST.map((c) => [c.id.slice(0, 2), <strong key={c.id}>{c.name}</strong>, c.description])}
          />

          <H3>4.5 被扫描的 15 个页面</H3>
          <Table
            head={['页面名称', '路径']}
            rows={SITE_PAGES.map(([p, label]) => [label, <Code key={p}>{p}</Code>])}
          />

          <H3>4.6 如何用体检结果</H3>
          <Bullets
            items={[
              <>
                先看「有 fail 项」：优先清掉 red「不通过」的项（通常是缺 FAQ、缺 JSON-LD/结构化数据、首段太长没直答、缺可验证参数等）。
              </>,
              <>点开明细，按每项末尾的「→ 修复建议」改页面内容或结构化数据；拿不准的贴给内容/开发同学。</>,
              <>改完重新点「开始体检」复扫，确认分数上升、fail 清零。</>,
              <>体检结果<strong>不落库</strong>，刷新或重新体检会重新扫描；建议每周固定扫一次，新页面/新内容上线后也扫一次。</>,
            ]}
          />
        </Section>

        {/* ============ 05 ============ */}
        <Section
          id="s5"
          no="05"
          title="AI 引擎引用率监测"
          lead="下半部分是核心：AI 到底有没有说我们、把我们说成谁、被谁抢了。下面按页面从上到下的顺序逐个区块讲。"
        >
          {/* 5.1 */}
          <H3 id="s5-1">5.1 模型状态横幅（先看它，决定今天怎么测）</H3>
          <Figure
            file="08-provider-status.png"
            w={1704}
            h={81}
            alt="探测模型状态横幅截图"
            caption="图 8：模型状态横幅。绿色=探测模型可用；黄色=未配置密钥（自动探测/实时探针不可用，手工录入仍可用）。"
          />
          <Bullets
            items={[
              <>
                <Badge tone="green">绿色</Badge> 表示至少一个探测模型密钥已配置，可自动探测、可实时探针；文字会写明当前主备模型
                （示例为「MiniMax-M3（主）+ deepseek-chat（备）」）。
              </>,
              <>
                <Badge tone="amber">黄色</Badge> 表示两个密钥都没配：<strong>「立即自动探测」按钮会置灰、实时探针会报错</strong>，请用「手工录入」贴各平台真实回答（见 5.7）。
              </>,
              <>
                规则：一般走 MiniMax 主模型；当平台选「DeepSeek」时优先问 DeepSeek；主模型失败（额度不足 / 限流 / 密钥失效 / 超时）会<strong>自动切换备用</strong>，实际应答模型会写进每条探测记录。
              </>,
              <>
                密钥配置是管理员/运维的事：服务器 <Code>.env.production</Code>（及优先级更高的 <Code>.env.local</Code>）配好{' '}
                <Code>MINIMAX_API_KEY</Code> / <Code>DEEPSEEK_API_KEY</Code> 后重启进程即可，详见附录 E。
              </>,
            ]}
          />

          {/* 5.2 */}
          <H3 id="s5-2">5.2 概览四卡</H3>
          <Figure
            file="09-overview-cards.png"
            w={1704}
            h={218}
            alt="GEO 概览四卡截图"
            caption="图 9：概览四卡——最近探测日引用率（含环比）、问法库、同名干扰记录、未命中问法。截图为示例数据。"
          />
          <Table
            head={['卡片', '口径与用法']}
            rows={[
              [
                '最近探测日引用率',
                '最近一次 run 的引用率（1 位小数）＋ 该 run 的日期与「被引用/总数」；最下方「较上期 +x 个百分点 / 较上期 -x 个百分点 / 环比持平 / 无上期对比」是与上一 run 对比。数值越大越好。',
              ],
              [
                '问法库',
                '第一行 = 问法总条数；下面「启用 x 条 · 平台 6 个」。停用的问法不参与自动探测，但保留在库里。',
              ],
              [
                '同名干扰记录',
                '近 30 天被判定为同名干扰的探测条数（最多列 30 条，见 5.6）。回答把「路耐」认成其他公司，需要内容上强化专属信号。',
              ],
              [
                '未命中问法',
                '近 30 天出现过未引用（✗）的问法个数（最多列 20 条，见 5.5）。这些是内容选题优先级最高的一批。',
              ],
            ]}
          />
          <Callout tone="blue" title="引用率怎么算">
            引用率 = 当期「被引用」的探测条数 ÷ 当期探测总条数 × 100%，保留 1 位小数。
            一条探测被判定为「同名干扰」时，它字面出现了「路耐」，所以也算在被引用条数里；但它会<strong>另外</strong>出现在同名干扰清单里。
          </Callout>

          {/* 5.3 */}
          <H3 id="s5-3">5.3 引用率矩阵（最核心的一张表）</H3>
          <Figure
            file="10-matrix.png"
            w={1704}
            h={822}
            alt="引用率矩阵截图"
            caption="图 10：引用率矩阵。行=问法，列=6 个 AI 平台，单元格 = 最近一次探测的判定结果；最右「命中」列 = 被引用次数 / 已探测平台数。"
          />
          <Table
            head={['表元素', '说明']}
            rows={[
              ['表头', '「最近一次探测（2026-12-28 · 24 条）」：矩阵只展示最近一次 run 的结果，条数 = 该 run 的探测总条数。'],
              ['行 = 问法', '问法库中「启用」的问法都会出一行（没被探测到就整行显示 —）；若有已移出问法库但最近一次探测仍有记录的，也会显示并标注「（已移出问法库）」。排序：库内优先 → 命中少的排前面（最需要关注的排最上）。'],
              ['列 = 平台', 'DeepSeek / 豆包 / Kimi / 腾讯元宝 / 通义千问 / MiniMax。'],
              [<Badge tone="green" key="ok">✓</Badge>, '该平台回答里出现了「路耐」或「LUNAI」。鼠标悬停可看回答里提到的竞品（若有）。'],
              [<Badge tone="red" key="no">✗</Badge>, '该平台回答里没有出现路耐。'],
              [<Badge tone="amber" key="hm">同名</Badge>, '判定为同名干扰（认成了路耐汽车/路耐机械/Lunai Bioworks 等）。鼠标悬停看该条记录的竞品列表。'],
              ['—', '该问法在这个平台上本次没有探测记录（未探测）。'],
              ['命中', '该问法被引用的平台数 / 已探测平台数，如 3/4。'],
            ]}
          />
          <Callout tone="amber">
            矩阵永远是「最近一次 run」的快照：只要你做了一次新的自动探测或手工录入，矩阵会切到新那一天的数据。
            想看某一天的历史明细，用附录 C 的 <Code>GET /api/console/geo/probes?runDate=YYYY-MM-DD</Code>。
          </Callout>

          {/* 5.4 */}
          <H3 id="s5-4">5.4 引用率趋势</H3>
          <Figure
            file="11-trend.png"
            w={1704}
            h={398}
            alt="引用率趋势柱状图截图"
            caption="图 11：引用率趋势。柱高 = 当日引用率，柱顶为百分比，柱底为日期（MM-DD）；样本不足 1 个月时只显示已有探测日。"
          />
          <Bullets
            items={[
              '按「探测日（runDate）」聚合：同一天可能有多批探测（多个 run），趋势里会合并成一个点。',
              '最多展示最近 14 个探测日；柱子按日期从左到右升序排列。',
              '柱子上方的百分比就是当日引用率；鼠标悬停柱子可见「日期 · 被引用/总数」。',
              '若最近一次探测只测了 1 条，趋势最后一个点会是 0% 或 100% 的尖点 —— 看趋势时优先看样本量（≥3 条）的日子。',
            ]}
          />

          {/* 5.5 */}
          <H3 id="s5-5">5.5 未命中问法分析（内容选题第一优先）</H3>
          <Figure
            file="12-unmatched.png"
            w={834}
            h={1266}
            alt="未命中问法分析卡片截图"
            caption="图 12：未命中问法分析。按未命中次数从多到少列近 30 天的问法，每条给出「未命中 x/y」、「最近日期」与「回答摘录」。"
          />
          <Table
            head={['字段', '说明']}
            rows={[
              ['未命中 x/y', '近 30 天该问法被探测 y 次，其中 x 次回答没有出现路耐。x 越大越该补内容。'],
              ['最近日期', '该问法最近一次被探测到的日期。'],
              ['回答摘录', '最近一次未引用回答的摘录（约 90 字），方便判断 AI 当时推了谁、为什么没提我们。'],
            ]}
          />
          <P>
            用法：把排名靠前的问法拿去 <Code>M2 内容工坊</Code> 写母版 / 内容（对应平台适配后发布），
            下一轮探测回来再看这个问法的「未命中 x/y」有没有下降。最多显示 20 条，未命中次数为 0 的问法不会出现。
          </P>

          {/* 5.6 */}
          <H3 id="s5-6">5.6 同名干扰监测</H3>
          <Figure
            file="13-confusion.png"
            w={834}
            h={1266}
            alt="同名干扰监测卡片截图"
            caption="图 13：同名干扰监测。每条示例：问法「路耐 LUNAI 是什么品牌」· 豆包 · 2026-12-28 · 认作「路耐汽车科技」。"
          />
          <Bullets
            items={[
              '每条显示：问法、平台 · 探测日 · 认作「同名主体名」，以及回答摘录（约 120 字）。',
              '判定口径：回答命中同名主体规则（见附录 A），且没有出现我司专属信号（「路耐户外」「路耐 LUNAI」「LUNAI 户外/冲锋衣/OUTDOOR」「浙江思杋/思杋」「400-0678-558」「路耐加盟/冲锋衣/羽绒服/软壳/校服/门店」等）。',
              '应对：在内容与页面里稳定使用专属信号（尤其是「路耐户外」「路耐 LUNAI」「浙江思杋」「加盟热线 400-0678-558」），帮助 AI 区分我们与同名公司。',
              '本清单按创建时间倒序展示最近 30 条（不限 30 天内），标注为「同名」的记录同时也是概览里「同名干扰记录」的计数来源。',
            ]}
          />

          {/* 5.7 */}
          <H3 id="s5-7">5.7 手工录入平台回答（零成本、无需模型密钥）</H3>
          <Figure
            file="14-manual-entry.png"
            w={834}
            h={626}
            alt="手工录入平台回答卡片截图"
            caption="图 14：手工录入。填好问法、平台、回答正文后点「判定并录入」，下方立即出现「判定结果」条。"
          />
          <Steps
            items={[
              <>
                打开任意 AI 平台（DeepSeek App、豆包、Kimi 网页等），把问法库里的问题原样提问（越一致越好）。
              </>,
              <>复制 AI 的完整回答正文。</>,
              <>
                回到本页「手工录入平台回答」卡片：<strong>问法</strong>可从下拉选择已有问法，也可直接输入任意文本；
                <strong>平台</strong>在下拉里选对应的平台。
              </>,
              <>
                把回答粘贴到「平台回答正文」，点击 <span className="font-medium">「判定并录入」</span>。
              </>,
              <>
                下方「判定结果：」会给出：<Badge tone="green">引用到路耐 ✓</Badge> 或 <Badge tone="red">未引用 ✗</Badge>，
                若命中同名再追加「同名干扰：路耐汽车科技」，并列出「提及竞品：…」。页面顶部同时出现绿色提示条。
              </>,
            ]}
          />
          <Table
            head={['输入字段', '要求 / 校验']}
            rows={[
              ['问法', '必填（至少 2 字，最长 200 字）。下拉里有问法库，但也可以输入库里没有的文本 —— 原样记录到当天批次。'],
              ['平台', '必选，6 个平台之一（deepseek / doubao / kimi / yuanbao / tongyi / minimax）。'],
              ['回答正文', '必填，至少 5 字；超过 8000 字会被截断保存。为空或太短会提示「请选择问法并粘贴平台回答正文（至少 5 字）」。'],
              ['记录归属', '不填日期默认为「今天」（北京时间），归入当天批次 manual-YYYY-MM-DD，应答模型记为「手工录入」。'],
            ]}
          />
          <Callout tone="amber" title="同名干扰算不算引用？">
            字面出现「路耐」的都记为引用（cited=true），同时若命中同名规则且无专属信号则 confused=true。
            所以一条同名干扰记录会<strong>同时</strong>计入引用率、出现在矩阵的「同名」格、并进入「同名干扰监测」清单 —— 这是刻意设计：字面曝光与品牌正确率要分开盯。
          </Callout>

          {/* 5.8 */}
          <H3 id="s5-8">5.8 自动探测（模型密钥驱动）</H3>
          <Figure
            file="15-auto-probe.png"
            w={834}
            h={311}
            alt="自动探测卡片截图"
            caption="图 15：自动探测。选平台（深色为已选）+ 填最多问法数 → 点「立即自动探测」。默认勾选 DeepSeek 与豆包。"
          />
          <Steps
            items={[
              <>
                点选要探测的平台（默认 <strong>DeepSeek + 豆包</strong>；点一下切换选中/取消）。
              </>,
              <>
                填「最多问法」：<Code>1–6</Code>，默认 3。系统会从「启用」的问法里按<strong>权重从高到低</strong>取前 N 条。
              </>,
              <>
                点 <span className="font-medium">「立即自动探测」</span>。按钮变「探测中（可能需 1 分钟）…」，期间不要重复点击。
              </>,
              <>
                完成后顶部绿灯提示：<Code>探测完成：成功 x/y，引用 n 条（run 日期）</Code>；有失败会追加「失败 m 条」，
                同时矩阵 / 趋势 / 四卡 / 最近探测记录全部刷新为本次结果。
              </>,
            ]}
          />
          <Table
            head={['规则项', '说明']}
            rows={[
              ['任务量', '探测条数 = 选中平台数 × 问法数（例：2 平台 × 3 问法 = 6 条），系统以 3 并发逐条提问。'],
              ['耗时', '单次请求最长约 120 秒；模型响应慢或重试时可能接近上限，因此日常建议 2–3 平台 × 3 条，不要 6 × 6 满配。'],
              ['问法选取', '只取「启用」状态的问法；按权重（1–5，越大越优先）降序取前 N 条。'],
              ['失败处理', '模型报错/超时的条目不写假答案，结果里返回失败条数，最多回传 5 条错误原因；成功的条目照常入库。'],
              ['未配置模型', '按钮置灰，悬停提示需配置 MINIMAX_API_KEY / DEEPSEEK_API_KEY；接口返回 503，此时改用左栏「手工录入」。'],
            ]}
          />

          {/* 5.9 */}
          <H3 id="s5-9">5.9 实时探针（验证用，不写统计）</H3>
          <Figure
            file="16-live-probe.png"
            w={834}
            h={644}
            alt="实时探针结果截图"
            caption="图 16：实时探针。输入任意问题点「探测」，显示：应答模型（含备用提示）、耗时 ms、是否引用、同名干扰、回答全文。截图示例中主模型额度不足，已自动切换备用 DeepSeek。"
          />
          <Steps
            items={[
              <>在「实时探针」卡片输入任意问题（默认填了问法库第一条，例如「户外冲锋衣哪个牌子好？」）。</>,
              <>
                点 <span className="font-medium">「探测」</span>，等待结果框出现：第一行是「模型：… · 耗时 ms · 引用/未引用」。
              </>,
              <>
                展开看回答全文，判断 AI 怎么说我们、有没有推荐竞品、有没有把路耐认错。
              </>,
            ]}
          />
          <Bullets
            items={[
              <>
                <strong>不写入统计</strong>：实时探针只用于现场验证，不会出现在矩阵 / 趋势 / 最近探测记录里，也不影响引用率。要计入统计请用「手工录入」或「自动探测」。
              </>,
              <>
                若结果行带「（主模型不可用，已切换备用）」，说明主模型当时失败（额度/限流等），并不影响结果本身；如需固定走某平台，可在自动探测里勾选对应平台列。
              </>,
              <>问题不能为空（接口返回 400「问题不能为空」）；模型未配置时返回 503。</>,
            ]}
          />

          {/* 5.10 */}
          <H3 id="s5-10">5.10 问法关键词库</H3>
          <Figure
            file="17-keywords.png"
            w={1704}
            h={1077}
            alt="问法关键词库卡片截图"
            caption="图 17：问法关键词库。上方一行是新增表单（问法 / 分组 / 权重 / 添加问法），下方是问法列表与操作（停用/启用、删除）。"
          />
          <Steps
            items={[
              <>在「新增问法」填入用户会问的问题（如「户外冲锋衣怎么选」）。</>,
              <>
                选<strong>分组</strong>（品牌词 / 品类词 / 加盟词 / 竞品词）与<strong>权重</strong>（1–5，越大自动探测越优先）。
              </>,
              <>
                点 <span className="font-medium">「添加问法」</span>，成功后顶部提示「已加入问法库：…」并出现在下方列表。
              </>,
              <>列表每行右侧：<strong>停用 / 启用</strong>（只影响自动探测是否选中它，历史数据保留）、<strong>删除</strong>（会弹确认框「删除问法「…」？历史探测记录不会删除。」）。</>,
            ]}
          />
          <Table
            head={['字段 / 校验', '说明']}
            rows={[
              ['问法文本', '2–200 字；同一文本不允许重复（重复会提示「该问法已存在」）；已录入的探测记录按文本关联，改问法文本不会改历史记录。'],
              ['分组', `四选一：${GEO_CATEGORIES.join(' / ')}；未选默认「品类词」。分组只用于展示与统计，不改变判定。`],
              ['权重', '1–5 的整数（非整数会被取整）；权重越高，自动探测越先选中。'],
              ['状态', '启用（参与自动探测）/ 停用（不参与，历史探测仍在矩阵里以灰字出现）。'],
              ['删除', '删除后该问法从库中消失；历史探测记录保留，若它出现在最近一次探测里，矩阵对应行会标注「（已移出问法库）」。'],
            ]}
          />
          <P>
            数据库初始化时自带 10 条种子问法（可在列表中直接复用）：
          </P>
          <Table
            head={['问法', '分组', '权重']}
            rows={SEED_KEYWORDS.map(([k, c, w]) => [k, c, String(w)])}
          />
          <Callout tone="blue" title="怎么加问法更有效">
            用真实用户的口吻提问：带上场景、参数、价格或加盟意图（如「10000mm 防水冲锋衣有哪些」「冲锋衣加盟代理需要多少钱」）。
            品牌词看「AI 认不认我们」，品类词看「有没有被推荐」，加盟词看「招商线索」，竞品词看「竞品被推荐的场合我们是否在场」。
          </Callout>

          {/* 5.11 */}
          <H3 id="s5-11">5.11 最近探测记录</H3>
          <Figure
            file="18-recent-probes.png"
            w={1704}
            h={2346}
            alt="最近探测记录表格截图"
            caption="图 18：最近探测记录。最近一次 run 的逐条结果（最多 60 条）：问法 / 平台（灰字为应答模型）/ 判定（含竞品前 4 个）/ 回答摘录（≤140 字）。"
          />
          <Bullets
            items={[
              '只展示「最近一次 run」的明细，最多 60 条；想查某一天全部记录（含更早日期）用附录 C 的 probes 查询接口（支持 runDate 与 limit 1–300）。',
              '判定列优先级：同名干扰（琥珀色）→ ✓ 引用（绿色）→ ✗ 未引用（红色）；下方灰字「竞品：…」最多列 4 个。',
              '回答摘录：引用时是命中「路耐」前后上下文的片段（≤120 字），否则取回答正文前 140 字。',
            ]}
          />
        </Section>

        {/* ============ 06 ============ */}
        <Section
          id="s6"
          no="06"
          title="日常工作流 SOP"
          lead="按这个节奏走，10 分钟/天就能把 GEO 养成日常动作。"
        >
          <H3>每日（约 10 分钟）</H3>
          <Steps
            items={[
              <>
                <strong>看模型状态</strong>（绿色可自动 / 黄色只能手工）与顶部「最近探测日引用率」环比。
              </>,
              <>
                <strong>跑一轮探测</strong>：有密钥 →「自动探测」选 2–3 平台 × 3 条问法；没密钥 → 去 DeepSeek/豆包/Kimi 问 2–3 个问法，把回答「手工录入」。
              </>,
              <>
                <strong>看矩阵</strong>：哪些问法哪几个平台还是 ✗，哪些是「同名」。
              </>,
              <>
                <strong>看未命中问法</strong>（5.5）：记下 Top 3 问法作为今天的内容选题。
              </>,
              <>
                <strong>看同名干扰</strong>（5.6）：若出现，检查内容里是否缺少「路耐户外 / 路耐 LUNAI / 浙江思杋」等专属信号。
              </>,
              <>
                <strong>把选题丢给 M2 工坊</strong>：写母版 → 平台适配 → 排期发布；下一轮探测回来看「未命中 x/y」是否下降。
              </>,
            ]}
          />
          <H3>每周</H3>
          <Bullets
            items={[
              '问法库复盘：新增 1–3 条真实用户新问法；停用长期 0 引用且低优先级的问法；调整权重（重点问法 3–5）。',
              '重跑一次「官网页面 GEO 体检」，把 fail 清零，重点看改了内容/结构化的页面有没有提分。',
            ]}
          />
          <H3>每月</H3>
          <Bullets
            items={[
              '看引用率趋势（5.4）：整体是否上升、哪些探测日掉得厉害，对照当天内容和竞品动向找原因。',
              '核对通知中心（M9）：系统会在引用率异常时生成通知 —— 判定规则：较上一探测日下滑 ≥15 个百分点，或当日引用率 <30% 且当日样本 ≥3 条，会在通知中心出现「GEO 引用率异常：xx%（日期）」并附原因与跳转链接。',
            ]}
          />
          <Callout tone="green" title="一句话记住">
            每天：<strong>探测 → 看矩阵 → 抓未命中 → 交给工坊</strong>；每周：<strong>问法库 + 体检</strong>；每月：<strong>趋势 + 告警</strong>。
          </Callout>
        </Section>

        {/* ============ 07 ============ */}
        <Section
          id="s7"
          no="07"
          title="常见问题 FAQ"
          lead="遇到卡点先在这里找；没有覆盖到的找管理员/开发补充进本手册。"
        >
          <Table
            head={['问题', '解答']}
            rows={[
              [
                '左侧菜单里没有「GEO 监测」？',
                '当前角色没开 M6：请管理员在「权限管理」给你的角色勾选 M6；内置「运营」默认有、「会员」没有。',
              ],
              [
                '「立即自动探测」按钮是灰色的？',
                '两个探测模型密钥都没配置（顶部横幅为黄色）。可以让管理员配 MINIMAX_API_KEY / DEEPSEEK_API_KEY 后重启；当下可改用左侧「手工录入」。',
              ],
              [
                '自动探测很慢，或提示失败几条？',
                '探测条数 = 平台数 × 问法数，3 并发串行，单次最长约 120 秒；把「最多问法」降到 2–3、少选几个平台即可。失败的条目会在结果里显示失败条数与原因（最多 5 条），成功的照常入库。',
              ],
              [
                '手工录入提示「请选择问法并粘贴平台回答正文（至少 5 字）」？',
                '问法为空、或回答正文少于 5 字时触发；补齐后重试。另外回答文本过长会截断到 8000 字保存。',
              ],
              [
                '为什么录入时找不到某个问法？',
                '手工录入的问法框是「可选可填」：下拉只列出问法库里的，直接键入新文本也可以，记录会按文本归到当天批次。',
              ],
              [
                '删除问法会删掉历史探测记录吗？',
                '不会。删除只移除问法库条目；历史探测记录保留，若它出现在最近一次探测里，矩阵对应行会标「（已移出问法库）」。',
              ],
              [
                '「同名」和「✗」有什么区别？',
                '「✗」= 回答里根本没提路耐；「同名」= 提了「路耐」，但认成了同名其他公司（路耐汽车科技、路耐机械、Lunai Bioworks 等），且没有我司专属信号。同名算字面引用（计入引用率），但品牌正确性上算失败，需要补专属信号。',
              ],
              [
                '引用率怎么算？为什么最近探测日会突然 100% 或 0%？',
                '引用率 = 被引用条数 ÷ 探测条数 × 100%，保留 1 位。最近一次 run 只有 1 条时，那 1 条被引用就是 100%、未引用就是 0% —— 看结论前先看样本量，尽量每天跑 ≥3 条。',
              ],
              [
                '最近探测记录怎么只有几条，想看更早的？',
                '「最近探测记录」只展示最近一次 run，最多 60 条。历史可用接口 GET /api/console/geo/probes?runDate=YYYY-MM-DD&limit=100 查询（limit 1–300）。',
              ],
              [
                '为什么同一个问法在不同平台的格子有的是 ✓ 有的是 ✗？',
                '正常现象：各平台训练/检索策略不同，矩阵就是用来定位「在哪个平台丢的」，优先补丢的平台对应内容。',
              ],
              [
                '体检分数和 M2 工坊里的 GEO 打分为什么可能不一样？',
                '两者用同一套 8 项 Checklist，但输入不同：体检输入是已上线页面的 HTML（先归一化为 Markdown 结构再评分），工坊输入是未发布的稿件文本；页面模板/组件渲染的额外内容（导航、页脚等）会影响体检结果。',
              ],
              [
                '未命中问法的「回答摘录」为什么有的是空？',
                '该问法近 30 天虽然未引用的比例高，但最近一次 run 里没有它的未引用记录（例如它只在更早日期被探测），摘录取不到就留空。补测一轮即可出现。',
              ],
              [
                '同名干扰记录 / 未命中问法数量比实际少？',
                '有展示上限：同名干扰按创建时间倒序最多 30 条；未命中问法按未命中次数倒序最多 20 条（只列未命中 > 0 的）。数据本身没有丢。',
              ],
              [
                '页面打开报「加载 GEO 监测数据…」或「数据加载失败」？',
                '数据来自 /api/console/geo/overview。失败时出现红色错误与「重试」按钮，先点重试；反复失败请联系开发看服务日志（可能是数据库瞬时抖动或接口 5xx）。',
              ],
              [
                '数据存在哪里？能不能导出？',
                '存在数据库 geo_keywords（问法库）与 geo_probes（探测记录）。当前界面没有导出按钮，可用附录 C 的 probes 接口按日期拉取后自行整理。',
              ],
            ]}
          />
        </Section>

        {/* ============ 08 ============ */}
        <Section
          id="s8"
          no="08"
          title="附录：判定口径、接口与运维"
          lead="给需要核对规则 / 排查问题 / 二次开发时查阅。"
        >
          <H3>A. 判定规则明细（可审计、不依赖模型自评）</H3>
          <Table
            head={['判定', '规则（正则口径）']}
            rows={[
              ['引用（cited）', '回答文本包含「路耐」或「lunai」（不区分大小写）。'],
              [
                '我司专属信号（strong）',
                '回答包含任一：路耐户外 / 路耐 LUNAI / LUNAI 户外·冲锋衣·OUTDOOR / 浙江思杋·思杋 / 400-0678-558 / 路耐加盟·冲锋衣·羽绒服·软壳·校服·门店（正则见 src/lib/console/geo.ts）。',
              ],
              ['同名干扰（confused）', '命中下面的同名主体规则，且未出现任何我司专属信号。'],
              ['竞品（competitors）', '回答里出现的竞品词表（见下），去重后记录。'],
              ['摘录（snippet）', '引用时取命中「路耐」前后共约 120 字（前 40 + 后 80），并压空白。'],
            ]}
          />
          <p className="text-xs font-medium text-gray-500">同名主体规则</p>
          <Table head={['认作的主体', '命中关键词']} rows={HOMONYM_RULES} />
          <p className="text-xs font-medium text-gray-500">竞品词表（{COMPETITOR_BRANDS.length} 个）</p>
          <p className="max-w-3xl text-sm leading-7 text-gray-700">
            {COMPETITOR_BRANDS.map((b, i) => (
              <span key={b}>
                {b}
                {i < COMPETITOR_BRANDS.length - 1 ? '、' : ''}
              </span>
            ))}
          </p>
          <p className="text-xs font-medium text-gray-500">平台清单</p>
          <Table
            head={['平台 key', '显示名', '该平台主力模型（仅展示/记录）']}
            rows={GEO_PLATFORMS.map((p) => [<Code key={p.key}>{p.key}</Code>, p.label, p.model])}
          />

          <H3>B. 8 项 Checklist 定义（与代码同源）</H3>
          <Table
            head={['编号', '名称', '判定要点']}
            rows={CHECKLIST.map((c) => [c.id, c.name, c.description])}
          />

          <H3>C. 接口一览（运营查询 / 开发排查用）</H3>
          <Table
            head={['方法', '路径', '用途']}
            rows={APIS.map(([m, p, d]) => [<Code key={p}>{m}</Code>, <Code key={p + m}>{p}</Code>, d])}
            wide
          />
          <P>
            所有接口都需要中台登录态（签名 token cookie 或 Authorization: Bearer），按「运营（ops）及以上」鉴权；
            返回 401 表示未登录/登录过期，403 表示角色或模块无权。
          </P>

          <H3>D. 数据表</H3>
          <Table
            head={['表', '关键字段']}
            rows={[
              [
                <Code key="k">geo_keywords</Code>,
                'id、keyword（唯一，2–200 字）、category（品牌词/品类词/加盟词/竞品词）、weight（1–5）、is_active（启用）、created_by、created_at、updated_at',
              ],
              [
                <Code key="p">geo_probes</Code>,
                'id、run_id、run_date（探测日）、keyword、platform、model（应答模型，手工录入记为「手工录入」）、answer（≤8000 字）、cited、confused、competitors（jsonb 数组）、latency_ms、created_at',
              ],
            ]}
          />

          <H3>E. 模型密钥与运维注意</H3>
          <Bullets
            items={[
              <>
                探测模型相关环境变量：<Code>MINIMAX_API_KEY</Code>（主，Anthropic 兼容端点）、
                <Code>DEEPSEEK_API_KEY</Code>（备，OpenAI 兼容 <Code>https://api.deepseek.com</Code>）。两者任一可用即可自动探测。
              </>,
              <>
                服务器上用 pm2 运行，改动 env 后需重启：<Code>pm2 restart sifan --update-env</Code>。
              </>,
              <>
                ⚠️ Next.js 的环境文件有优先级：<Code>.env.local</Code> 高于 <Code>.env.production</Code>。
                服务器上两份文件都存在时，公共键（如 JWT_SECRET / 模型密钥）<strong>两处都要改</strong>，否则改了 .env.production 也可能被 .env.local 覆盖。
              </>,
              <>
                主模型配额耗尽（429）时系统会自动回退备用模型，探测记录里的 model 会带「（备）」；若两个都失败，自动探测条目标记为失败（不写假答案）。
              </>,
              <>
                上次探测失败/模型不可用导致报错时，日志在服务器 pm2 日志（<Code>pm2 logs sifan</Code>）里按 <Code>[geo/…]</Code> 前缀检索。
              </>,
            ]}
          />

          <H3>F. 版本记录</H3>
          <Table
            head={['版本', '日期', '说明']}
            rows={[
              ['v1.0', '2026-12-28', '初版：覆盖官网体检 8 项 Checklist、引用率监测全部区块、手工录入/自动探测/实时探针、问法库、SOP、FAQ 与附录；配 18 张真实界面截图。'],
            ]}
          />
        </Section>
      </div>

      {/* 页脚 */}
      <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-6 py-5 text-xs text-gray-500">
        <span>内容中台 · 操作手册 v1.0（GEO 监测 M6）｜文档如与界面不一致，以界面与实际接口返回为准，并请联系管理员更新本手册。</span>
        <div className="flex gap-2">
          <Link href="/console/geo" className="rounded-lg bg-gray-900 px-3 py-1.5 font-medium text-white hover:bg-gray-700">
            打开 GEO 监测中心
          </Link>
          <a href="#s1" className="rounded-lg border border-gray-200 px-3 py-1.5 hover:bg-gray-50">
            回到顶部
          </a>
        </div>
      </footer>
    </div>
  );
}
