"use client";

import { EditorialStatus } from "@/components/editorial-status";
import { Footer } from "@/components/footer";
import { NavBar } from "@/components/nav-bar";

export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <NavBar />
      <main id="main-content" tabIndex={-1} className="flex-1 pt-(--neobar-space)">
        <EditorialStatus
          kicker="Error / 页面出错"
          title="Something Went Wrong"
          titleZh="页面加载时遇到意外错误"
          description="An unexpected error interrupted this page. You can try rendering it again or continue reading another section."
          descriptionZh="加载此页时发生了意外错误。你可以重试当前页面，或前往站点其他栏目。"
          onRetry={reset}
        />
      </main>
      <Footer />
    </>
  );
}
