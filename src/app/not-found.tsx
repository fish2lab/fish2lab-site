import type { Metadata } from "next";
import { Gelasio, Ubuntu_Mono } from "next/font/google";

import { EditorialStatus } from "@/components/editorial-status";
import { Footer } from "@/components/footer";
import { NavBar } from "@/components/nav-bar";

// The root layout only carries the shared Noto Serif SC family; the main-site
// faces live in `(main)/layout.tsx`. This page renders outside that route
// group, so declare the families it uses without preloading them.
const gelasio = Gelasio({
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});
const ubuntuMono = Ubuntu_Mono({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  preload: false,
});
const FONT_VARS = `:root{--font-gelasio:${gelasio.style.fontFamily};--font-ubuntu-mono:${ubuntuMono.style.fontFamily}}`;

export const metadata: Metadata = {
  title: "404 — Page Not Found",
  description:
    "The page you requested could not be found or may have moved. 你访问的页面不存在，或已迁移到新的地址。",
};

export default function NotFound() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: FONT_VARS }} />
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
