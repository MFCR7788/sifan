import type { Metadata } from "next";
import { AuthProvider } from "@/contexts/AuthContext";
import ChatBox from "@/components/ChatBox";
import LunaiAssistant from "@/components/lunai/LunaiAssistant";
import { ToastProvider } from "@/components/Toast";
import { JsonLd, organizationLd, websiteLd } from "@/components/seo/JsonLd";
import "./globals.css";
import { SITE } from '@/lib/site';
import { factSentence } from '@/lib/facts';

// 说明：原用 next/font/google 拉取 Geist，构建期依赖外网，
// 网络波动即导致构建失败。极简编辑风本就依赖系统无衬线（Helvetica / PingFang），
// 故改为系统字体栈，构建零外部依赖。
export const metadata: Metadata = {
  title: "路耐 LUNAI · 校服与户外双品牌 | 山高路远·一件路耐",
  description: factSentence(),
  keywords: [
    "路耐",
    "LUNAI",
    "浙江思杋服饰",
    "路耐户外",
    "路耐少年",
    "校服",
    "冲锋衣",
    "鹅绒服",
    "户外装备",
    "加盟",
    "店中店",
    "智慧零售",
  ],
  alternates: { canonical: `https://${SITE.domain}` },
  openGraph: {
    title: "路耐 LUNAI · 校服与户外双品牌",
    description: factSentence(),
    url: `https://${SITE.domain}`,
    siteName: "路耐 LUNAI",
    locale: "zh_CN",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        {/* 全站结构化数据：Organization + WebSite（AI 引擎识别「这是什么公司」） */}
        <JsonLd data={[organizationLd(), websiteLd()]} />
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
