// 数据库连接唯一入口（coze-coding-dev-sdk 的 drizzle 实例 + 连接池）
//
// 2026-12-29 性能第二批（任务 D）：
//   原实现在 NODE_ENV !== 'production' 时返回一个 mockDb（只有 select/from/where/limit
//   与 insert/values/returning 几个假方法），本地跑不通任何真实逻辑，所有验证只能上生产。
//   现在开发环境同样连真实数据库（.env.local 的 PGDATABASE_URL 指向测试库）。
//
// 护栏（2026-12-29 评审整改 P2-1）：
//   1) 全仓库禁止 `import { getDb } from 'coze-coding-dev-sdk'`（eslint no-restricted-imports 门禁），
//      所有调用点统一走本模块的 getDb / getPool —— 此前 33 个文件直连 SDK，护栏只盖住
//      走本地封装的调用点，等于没盖住；
//   2) 断言对象改为「SDK 建池时实际使用的 URL」：先经 SDK 的 getDbUrl()（内部会做它的
//      loadEnv()：dotenv 读 .env / 平台身份取数）拿到最终 URL 再比对生产实例标识，
//      避免「PGDATABASE_URL 未设 → 断言提前 return → SDK 随后自己从 .env 加载了生产地址」的绕过窗口。
import * as schema from './shared/schema';
import {
  getDb as sdkGetDb,
  getPool as sdkGetPool,
  getDbUrl as sdkGetDbUrl,
} from 'coze-coding-dev-sdk';

// 导出类型
export * from './shared/schema';

/** 生产实例标识（火山 RDS 实例主机名前缀，见 .env.production 的 PGDATABASE_URL） */
const PROD_PG_IDENTITY = 'cp-cute-mist-247e1363';

/**
 * SDK 建池时实际使用的数据库 URL（与 SDK 内部 createPoolWithRetry → getDbUrl() 完全一致）。
 * - getDbUrl() 内部会先调 SDK 的 loadEnv()：PGDATABASE_URL 为空时按需 dotenv.config() 读 .env，
 *   再退到平台身份取环境变量 —— 这正是此前护栏的盲区（断言发生在 env 加载之前）。
 * - 未配置时 getDbUrl() 抛错，退回读环境变量（可能为空），交给 SDK 自己抛原始提示。
 */
function resolvedDbUrl(): string | null {
  try {
    return sdkGetDbUrl();
  } catch {
    return process.env.PGDATABASE_URL || process.env.DATABASE_URL || null;
  }
}

function assertNotProdInDev(url: string | null) {
  if (process.env.NODE_ENV === 'production') return;
  if (!url) return; // 未配置：交给 SDK 抛「Database URL not configured」
  if (url.includes(PROD_PG_IDENTITY)) {
    throw new Error(
      `[db] 非生产环境禁止连接生产库（最终连接地址命中生产实例 ${PROD_PG_IDENTITY}）。` +
        '请把 .env.local 的 PGDATABASE_URL 指向本地/测试库，且本机不要放 .env（SDK 兜底会读它）。'
    );
  }
}

/**
 * 取数据库实例（异步单例，SDK 内部做连接池与重试）。
 * 用法：`const db = await getDb(); await db.select()...`
 */
export async function getDb() {
  assertNotProdInDev(resolvedDbUrl());
  const db = await sdkGetDb();
  // 二次断言（纵深防御）：理论上首查已覆盖；若 SDK 在两次调用之间才被别处首次 loadEnv，
  // 这里仍能在把实例交出去之前拦住，不让后续查询发出去。
  assertNotProdInDev(resolvedDbUrl());
  return db;
}

/**
 * 取连接池（原始 pg Pool，仅 cover-images / ai-images 直写 SQL 的旧接口在用）。
 * 与 getDb 共用同一道「非生产禁止连生产库」护栏。
 */
export async function getPool(...args: Parameters<typeof sdkGetPool>) {
  assertNotProdInDev(resolvedDbUrl());
  return sdkGetPool(...args);
}

/** 仅供类型引用 */
export type Database = Awaited<ReturnType<typeof getDb>> & { schema?: typeof schema };
