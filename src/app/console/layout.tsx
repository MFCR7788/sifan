import ConsoleShell from './console-shell';
import { requireConsolePage } from '@/lib/console/guard';

/**
 * 内容中台布局（服务端）
 *
 * 鉴权在服务端完成 —— 未登录或角色不足时直接重定向，
 * 浏览器拿不到中台 HTML。这与 API 层的 requireOps / requireConsoleAdmin
 * 构成两道独立防线（页面级 / 接口级）。
 *
 * 中台是员工视图，不参与 SEO，因此不设独立 metadata。
 */
export default async function ConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const viewer = await requireConsolePage('ops');

  return <ConsoleShell viewer={viewer}>{children}</ConsoleShell>;
}
