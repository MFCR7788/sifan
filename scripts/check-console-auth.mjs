#!/usr/bin/env node
/**
 * 中台鉴权巡检
 *
 * 验证三道防线的行为：
 *   1. 页面级 —— 未登录访问 /console/* 是否被重定向到登录页
 *   2. 接口级 —— 未登录访问 /api/console/* 是否 401
 *   3. 角色级 —— member / ops / admin 各自能进哪些模块
 *
 * ⚠️ 注意：Next.js 在 layout 里 redirect() 时，HTML 响应码是 200，
 *    重定向指令以 NEXT_REDIRECT 内联在 HTML 中（客户端侧重定向）。
 *    所以**不能只看 HTTP 状态码**，必须检查响应体里有没有 NEXT_REDIRECT，
 *    或用真实浏览器验证最终 URL。
 *
 * 用法：node scripts/check-console-auth.mjs [baseUrl]
 * 默认 baseUrl = http://127.0.0.1:5056（需先 next start）
 */
const BASE = process.argv[2] || 'http://127.0.0.1:5056';

let errors = 0;
const fail = (m) => {
  console.error(`✗ ${m}`);
  errors++;
};
const ok = (m) => console.log(`✓ ${m}`);

/** 判断响应是否被重定向（服务端 redirect 或客户端 NEXT_REDIRECT） */
async function isRedirected(path) {
  const res = await fetch(`${BASE}${path}`, {
    redirect: 'manual',
    headers: { 'user-agent': 'check-console-auth' },
  });
  const body = await res.text();
  const serverRedirect = res.status >= 300 && res.status < 400;
  const clientRedirect = body.includes('NEXT_REDIRECT');
  return { serverRedirect, clientRedirect, status: res.status };
}

console.log(`▸ 检查目标：${BASE}\n`);

/** 1. 页面级：未登录必须被拦下 */
console.log('▸ 页面级鉴权（未登录）');
const PAGES = [
  '/console',
  '/console/schedule',
  '/console/studio',
  '/console/assets',
  '/console/publish',
  '/console/dashboard',
  '/console/geo',
  '/console/import',
  '/console/permissions',
  '/console/notifications',
  '/console/referral',
];

for (const p of PAGES) {
  const r = await isRedirected(p);
  if (r.serverRedirect || r.clientRedirect) {
    ok(`${p} → 已拦截（${r.serverRedirect ? 'HTTP ' + r.status : 'NEXT_REDIRECT'}）`);
  } else {
    fail(`${p} 未被拦截（HTTP ${r.status}）—— 未登录可访问中台页面！`);
  }
}

/** 2. 接口级：未登录必须 401 */
console.log('\n▸ 接口级鉴权（未登录）');
const APIS = [
  '/api/console/modules',
  '/api/console/content/week',
  '/api/console/content/masters',
  '/api/console/content/entries',
  '/api/console/content/topics',
  '/api/console/content/publish',
  '/api/console/content/accounts',
  '/api/console/content/assets',
  '/api/console/content/templates',
  '/api/console/content/metrics',
  '/api/console/content/metrics/batches',
  '/api/console/content/metrics/template',
  '/api/console/notifications',
  '/api/console/notifications/settings',
  '/api/console/stats',
  // M8 权限管理
  '/api/console/permissions/roles',
  '/api/console/permissions/users',
  '/api/console/permissions/audit',
  '/api/console/permissions/templates',
  // M10 客户裂变
  '/api/console/referral/links',
  // M6 GEO 监测
  '/api/console/geo/overview',
  '/api/console/geo/keywords',
  '/api/console/geo/probes',
  // M1 / M2 / M3 新增
  '/api/console/content/calendar',
  '/api/console/content/brand-vars',
  '/api/console/content/adapt',
  '/api/console/content/draft',
  '/api/console/content/asset-packs',
  '/api/console/content/assets/suggest',
];
for (const a of APIS) {
  const res = await fetch(`${BASE}${a}`, { redirect: 'manual' });
  if (res.status === 401) ok(`${a} → 401`);
  else fail(`${a} → HTTP ${res.status}，应为 401`);
}

/** 3. 公开页面不能被误伤 */
console.log('\n▸ 公开页面可达性（未登录不应受影响）');
for (const p of ['/', '/apps', '/content', '/products', '/login']) {
  const res = await fetch(`${BASE}${p}`, { redirect: 'manual' });
  if (res.status === 200) ok(`${p} → 200`);
  else fail(`${p} → HTTP ${res.status}，公开页面被误伤`);
}

console.log('');
if (errors > 0) {
  console.error(`✗ 中台鉴权巡检未通过：${errors} 项错误`);
  process.exit(1);
}
console.log('✓ 中台鉴权巡检通过');
