// 数据库连接导出（coze-coding-dev-sdk 的 drizzle 实例）
//
// 2026-12-29 性能第二批（任务 D）：
//   原实现在 NODE_ENV !== 'production' 时返回一个 mockDb（只有 select/from/where/limit
//   与 insert/values/returning 几个假方法），本地跑不通任何真实逻辑，所有验证只能上生产。
//   现在开发环境同样连真实数据库（.env.local 的 PGDATABASE_URL 指向测试库）。
//
// 护栏：非生产环境若 PGDATABASE_URL / DATABASE_URL 命中生产实例标识，直接抛错，
//       防止本地 dev 误连生产库（例如 .env.production 被 dotenv 提前加载到别处）。
import * as schema from './shared/schema';
import { getDb as sdkGetDb } from 'coze-coding-dev-sdk';

// 导出类型
export * from './shared/schema';

/** 生产实例标识（火山 RDS 实例主机名前缀，见 .env.production 的 PGDATABASE_URL） */
const PROD_PG_IDENTITY = 'cp-cute-mist-247e1363';

function assertNotProdInDev() {
  if (process.env.NODE_ENV === 'production') return;
  const url = process.env.PGDATABASE_URL || process.env.DATABASE_URL || '';
  if (!url) return; // 未配置：交给 SDK 抛「Database URL not configured」
  if (url.includes(PROD_PG_IDENTITY)) {
    throw new Error(
      `[db] 非生产环境禁止连接生产库（PGDATABASE_URL 命中生产实例 ${PROD_PG_IDENTITY}）。` +
        '请把 .env.local 的 PGDATABASE_URL 指向本地/测试库。'
    );
  }
}

/**
 * 取数据库实例（异步单例，SDK 内部做连接池与重试）。
 * 用法：`const db = await getDb(); await db.select()...`
 */
export async function getDb() {
  assertNotProdInDev();
  return sdkGetDb();
}

/** 仅供类型引用 */
export type Database = Awaited<ReturnType<typeof getDb>> & { schema?: typeof schema };
