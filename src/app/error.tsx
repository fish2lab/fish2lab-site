"use client";

import { Gelasio, Ubuntu_Mono } from "next/font/google";

import { EditorialStatus } from "@/components/editorial-status";
import { Footer } from "@/components/footer";
import { NavBar } from "@/components/nav-bar";

// Mirrors `src/app/not-found.tsx`: this boundary renders outside the `(main)`
// route group, so it must declare the editorial families itself.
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

export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: FONT_VARS }} />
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
