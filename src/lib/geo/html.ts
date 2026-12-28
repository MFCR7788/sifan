/**
 * HTML → 可扫描文本（GEO Checklist 预处理）
 *
 * 为什么需要：
 *   checklist.ts 移植自 geo_check.py，判定规则面向 Markdown 内容稿
 *   （首段按空行切分、标题是 `## ` 前缀）。直接喂 Next.js 渲染出的
 *   单行 HTML 会导致三个误判：
 *     1. 首段 = 整页 HTML（没有空行）→ 必然超 80 字判 fail
 *     2. `<h2>` 不被认作标题 → 第 4 项恒为 warn
 *     3. `<h2>常见问题</h2>` 找不到 → 第 5 项恒为 fail
 *
 * 处理原则：只做「还原结构」，不改判定规则。
 *   - 只取 `<main>` 正文（无 main 时剔除 header/nav/footer 站点框架），
 *     导航与页脚是全站重复样板，不代表本页内容
 *   - `<head>` 丢弃，但 JSON-LD 保留在文末（第 8 项要检测 script 标签）
 *   - h1 是页面标题而非首段 → 不进入正文（避免首段被标题短路）
 *   - h2/h3 → Markdown `## / ###`，使第 4、5 项可正常判定
 *   - 块级元素闭合处输出空行，让「首段」对齐视觉上的首段
 *   - 去除 script/style/svg 等非可见内容，解码常见 HTML 实体
 */

const ENTITY_MAP: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&mdash;': '—',
  '&ndash;': '–',
  '&hellip;': '…',
  '&times;': '×',
  '&middot;': '·',
  '&yen;': '¥',
};

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&[a-z]+;/gi, (m) => ENTITY_MAP[m.toLowerCase()] ?? m);
}

function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** 是否为 HTML 文档（用于自动判断是否走归一化） */
export function looksLikeHtml(s: string): boolean {
  return /<\/?(html|head|body|div|section|main|article|h[1-6])\b/i.test(s);
}

/**
 * 把官网页面 HTML 转成 Checklist 可判定的文本
 */
export function htmlToScanText(html: string): string {
  // 1. 收集 JSON-LD，稍后追加到文末
  const jsonLd: string[] = [];
  let s = html.replace(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    (_, body: string) => {
      jsonLd.push(body.trim());
      return '';
    }
  );

  // 2. 去掉 <head> 与所有非可见元素
  s = s.replace(/<head[\s\S]*?<\/head>/gi, ' ');
  s = s
    .replace(/<(script|style|noscript|svg|template|iframe)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  // 2.5 只取正文主体：优先 <main>，否则剔除站点框架
  const main = s.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  if (main) {
    s = main[1];
  } else {
    s = s
      .replace(/<header[\s\S]*?<\/header>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  }

  // 3. 标题还原为 Markdown：h1 是页面标题，不入正文
  s = s.replace(/<h1[^>]*>[\s\S]*?<\/h1>/gi, '\n\n');
  s = s.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, t: string) => `\n\n## ${stripTags(t)}\n\n`);
  s = s.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, t: string) => `\n\n### ${stripTags(t)}\n\n`);
  s = s.replace(/<h[4-6][^>]*>([\s\S]*?)<\/h[4-6]>/gi, (_, t: string) => `\n\n### ${stripTags(t)}\n\n`);

  // 4. 块级元素 → 空行分段；列表项 → `- `
  s = s.replace(/<li[^>]*>/gi, '\n\n- ');
  s = s.replace(
    /<\/(p|div|section|article|main|aside|header|footer|nav|li|ul|ol|dl|dt|dd|blockquote|table|tr|figure|figcaption|form)>/gi,
    '\n\n'
  );
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/(td|th)>/gi, ' ');

  // 5. 去标签（保留换行！）+ 实体解码 + 空白收敛
  s = s.replace(/<[^>]+>/g, ' ');
  s = decodeEntities(s);
  s = s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // 6. JSON-LD 追加到文末，保留 script 标签供第 8 项判定
  if (jsonLd.length > 0) {
    s +=
      '\n\n' +
      jsonLd
        .map((j) => `<script type="application/ld+json">${j}</script>`)
        .join('\n');
  }

  return s;
}

/** 自动判定：HTML 走归一化，其余原样返回 */
export function toScanText(input: string): string {
  return looksLikeHtml(input) ? htmlToScanText(input) : input;
}
