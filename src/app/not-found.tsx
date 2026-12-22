import type { Metadata } from "next";

import { EditorialStatus } from "@/components/editorial-status";
import { Footer } from "@/components/footer";
import { NavBar } from "@/components/nav-bar";

export const metadata: Metadata = {
  title: "404 — Page Not Found",
  description:
    "The page you requested could not be found or may have moved. 你访问的页面不存在，或已迁移到新的地址。",
};

export default function NotFound() {
  return (
    <>
      <NavBar />
      <main id="main-content" tabIndex={-1} className="flex-1 pt-(--neobar-space)">
        <EditorialStatus
          kicker="404 / 未找到页面"
          title="Page Not Found"
          titleZh="此页不存在或已迁移"
          description="The page you requested could not be found or may have moved."
          descriptionZh="你访问的页面不存在，或已迁移到新的地址。"
        />
      </main>
      <Footer />
    </>
  );
}
