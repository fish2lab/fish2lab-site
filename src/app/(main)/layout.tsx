import { Gelasio, Ubuntu_Mono } from "next/font/google";
import { ViewTransition } from "react";

import { Footer } from "@/components/footer";
import { NavBar } from "@/components/nav-bar";

const gelasio = Gelasio({
  subsets: ["latin"],
  style: "normal",
  display: "swap",
  preload: true,
});

// The italic is loaded on purpose: without it every <em> is a slanted copy
// of the roman that the browser fakes. Preload stays off because most pages
// have no Latin italics; Chinese is kept upright separately by
// `font-synthesis-style: none` in globals.css.
const gelasioItalic = Gelasio({
  subsets: ["latin"],
  style: "italic",
  display: "swap",
  preload: false,
});

const ubuntuMono = Ubuntu_Mono({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  preload: true,
});

const FONT_VARS = `:root{--font-gelasio:${gelasio.style.fontFamily};--font-gelasio-italic:${gelasioItalic.style.fontFamily};--font-ubuntu-mono:${ubuntuMono.style.fontFamily}}`;

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: FONT_VARS }} />
      <NavBar />
      {/* The NeoBar is fixed, so it takes no space in the flow; the page
          reserves its own clearance instead. The ViewTransition wraps the
          page, not the chrome: every route change crossfades the content
          while the bar and footer hold still. */}
      <main id="main-content" tabIndex={-1} className="flex-1 pt-(--neobar-space)">
        <ViewTransition name="page">{children}</ViewTransition>
      </main>
      <Footer />
    </>
  );
}
