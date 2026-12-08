import type { Metadata } from "next";
import { AuthProvider } from "@/contexts/AuthContext";
import ChatBox from "@/components/ChatBox";
import LunaiAssistant from "@/components/lunai/LunaiAssistant";
import { ToastProvider } from "@/components/Toast";
import "./globals.css";
import { SITE } from '@/lib/site';

// 说明：原用 next/font/google 拉取 Geist，构建期依赖外网，
// 网络波动即导致构建失败。极简编辑风本就依赖系统无衬线（Helvetica / PingFang），
// 故改为系统字体栈，构建零外部依赖。
export const metadata: Metadata = {
  title: "路耐 LUNAI · 浙江思杋服饰有限公司 | 山高路远·一件路耐",
  description:
    `浙江思杋服饰有限公司旗下「路耐 LUNAI」主品牌，下设路耐少年与路耐户外两条产品系列。一个主品牌、两条产品系列、六大运营模块、一个可复制的 50 ㎡ 双品类单店模型。加盟热线 ${SITE.hotline}。`,
  keywords: [
    "路耐",
    "LUNAI",
    "浙江思杋服饰",
    "校服",
    "冲锋衣",
    "户外装备",
    "加盟",
    "店中店",
    "智慧零售",
  ],
  openGraph: {
    title: "路耐 LUNAI · 山高路远·一件路耐",
    description:
      "一个主品牌，两条产品系列，六大运营模块，一个可复制的单店模型。",
    url: "https://www.zjsifan.com",
    siteName: "路耐 LUNAI",
    locale: "zh_CN",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        <AuthProvider>
          <ToastProvider>
            {children}
            <ChatBox />
            <LunaiAssistant />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
