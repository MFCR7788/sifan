import type { NextConfig } from "next";
import fs from "fs";
import path from "path";

/**
 * 构建期护栏：调试/测试路由绝不允许进入生产构建。
 * 命中即让构建失败，而不是静默发布。
 */
function assertNoDebugRoutes() {
  if (process.env.NODE_ENV !== "production") return;

  const apiDir = path.join(process.cwd(), "src", "app", "api");
  const banned: string[] = [];
  for (const dir of ["test", "debug", "_dev"]) {
    const full = path.join(apiDir, dir);
    if (fs.existsSync(full)) {
      for (const entry of fs.readdirSync(full, { recursive: true })) {
        const rel = String(entry);
        if (rel.endsWith("route.ts")) banned.push(`src/app/api/${dir}/${rel}`);
      }
    }
  }

  // 调试页面：src/app 下任意层级含 debug / test 的页面目录
  const appDir = path.join(process.cwd(), "src", "app");
  const walk = (dir: string, trail: string[] = []) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const next = path.join(dir, entry.name);
      const nextTrail = [...trail, entry.name];
      const segment = entry.name.toLowerCase();
      if ((segment.includes("debug") || segment.includes("test")) &&
          fs.existsSync(path.join(next, "page.tsx"))) {
        banned.push(`src/app/${nextTrail.join("/")}/page.tsx`);
      }
      walk(next, nextTrail);
    }
  };
  walk(appDir);

  if (banned.length > 0) {
    throw new Error(
      `[安全护栏] 生产构建中存在调试资产，已中止构建：\n  - ${banned.join("\n  - ")}\n` +
        `请删除这些路由/页面，或将其移出 src/app。`
    );
  }
}

assertNoDebugRoutes();

/**
 * 开发环境护栏（2026-12-29 性能第二批 任务 D）：
 * 非生产环境进程若拿到指向生产 RDS 实例（火山 cp-cute-mist-247e1363）的库地址，
 * 在启动阶段就抛错退出，避免 `npm run dev` 误连生产库。
 * 与 src/storage/database/db.ts 的运行时校验配套：这里覆盖整站（含直接 import SDK getDb 的路由），
 * 那里覆盖单个调用点。
 */
function assertDevNotProdDb() {
  if (process.env.NODE_ENV === "production") return;
  const url = process.env.PGDATABASE_URL || process.env.DATABASE_URL || "";
  if (url.includes("cp-cute-mist-247e1363")) {
    throw new Error(
      "[db] 非生产环境禁止连接生产库：PGDATABASE_URL / DATABASE_URL 命中生产实例 cp-cute-mist-247e1363。" +
        "请把 .env.local 的 PGDATABASE_URL 指向本地或测试库。"
    );
  }
}

assertDevNotProdDb();

const nextConfig: NextConfig = {
  /**
   * 路由归并（2026-12-28）：AI 能力统一收进 /tool/*，扫码页独立成 /scan，
   * 订单详情改复数。旧路径全部 301 保外链与老书签。
   */
  async redirects() {
    // 用 statusCode 显式给 301（permanent: true 在 Next 16 下产出的是 308）
    return [
      { source: "/mobile-admin", destination: "/scan", statusCode: 301 },
      { source: "/magic-ai", destination: "/tool/ai-assistant", statusCode: 301 },
      { source: "/video-gen", destination: "/tool/video-generation", statusCode: 301 },
      { source: "/general-web", destination: "/tool/general-web", statusCode: 301 },
      { source: "/order/:orderNumber", destination: "/orders/:orderNumber", statusCode: 301 },
      // 2026-12-30 品牌口径统一：产品对外一律称「路耐」，原系列名（星野/凌云/风行）
      // 只作历史别名保留，URL 全部 301 到新地址 —— 外链、老书签、AI 引擎已收录的
      // 链接都不能断，否则 GEO 侧的引用权重会掉。
      { source: "/products/xingye-10000-waterproof-jacket", destination: "/products/lunai-10000-waterproof-jacket", statusCode: 301 },
      { source: "/products/lingyun-down-jacket", destination: "/products/lunai-95g-down-jacket", statusCode: 301 },
      { source: "/products/fengxing-softshell", destination: "/products/lunai-softshell", statusCode: 301 },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '42.121.218.14',
      },
      {
        protocol: 'https',
        hostname: 'www.zjsifan.com',
      },
      {
        protocol: 'https',
        hostname: 'zjsifan.com',
      },
    ],
    formats: ['image/webp', 'image/avif'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000,
  },
  experimental: {
    optimizeCss: true,
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.optimization = {
        ...config.optimization,
        splitChunks: {
          ...config.optimization.splitChunks,
          cacheGroups: {
            ...config.optimization.splitChunks?.cacheGroups,
            images: {
              name: 'images',
              chunks: 'all',
              test: /\.(png|jpg|jpeg|gif|webp|avif|svg)$/i,
              priority: 10,
            },
          },
        },
      };
    }
    return config;
  },
};

export default nextConfig;