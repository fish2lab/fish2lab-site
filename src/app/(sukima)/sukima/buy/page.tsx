import type { Metadata } from "next";

import BuyPage from "@/components/sukima/pages/BuyPage";

export const metadata: Metadata = {
  title: "购买指引 / Purchase Guide",
  description: "隙间月影制品购买指引与付款方式。",
  alternates: { canonical: "/buy" },
};

/**
 * 静态内容由服务端直接输出，仅订单票据与邮件预填两块在 BuyPage 内部用
 * 局部 <Suspense> 隔离客户端查询串读取。
 */
export default function Page() {
  return <BuyPage />;
}
