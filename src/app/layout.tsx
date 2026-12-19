import type { Metadata } from "next";
import { Gelasio, Noto_Serif_SC, Ubuntu_Mono } from "next/font/google";
import { ViewTransition } from "react";

import { Footer } from "@/components/footer";
import { NavBar } from "@/components/nav-bar";
import {
  HTML_LANG,
  OG_LOCALE,
  SITE_AUTHOR,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/site";

import "./globals.css";

// The italic is loaded on purpose: without it every <em> is a slanted copy
// of the roman that the browser fakes. Chinese is kept upright separately,
// by `font-synthesis-style: none` in globals.css.
const gelasio = Gelasio({
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-gelasio",
});

// The Chinese fallback for readers without Songti SC (Windows, Android,
// Linux). Self-hosted by next/font from our own origin — no request reaches
// Google at runtime, which is what a reader in China needs — and served as
// Google's ~100 unicode-range slices, so a page only downloads the slices
// for the characters it actually sets. Never preloaded: which slices a page
// needs is unknowable in advance, and macOS readers never fetch any.
const notoSerifSC = Noto_Serif_SC({
  weight: ["400", "600"],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-noto-serif-sc",
});

const ubuntuMono = Ubuntu_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
  variable: "--font-ubuntu-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s — ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  authors: [{ name: SITE_AUTHOR.name, url: `${SITE_URL}/about` }],
  creator: SITE_AUTHOR.name,
  publisher: SITE_NAME,
  referrer: "strict-origin-when-cross-origin",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: OG_LOCALE,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    creator: "@Chypre271828",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang={HTML_LANG}
      className={`${gelasio.variable} ${notoSerifSC.variable} ${ubuntuMono.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <NavBar />
        {/* The NeoBar is fixed, so it takes no space in the flow; the page
            reserves its own clearance instead. The ViewTransition wraps the
            page, not the chrome: every route change crossfades the content
            while the bar and footer hold still. */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 pt-(--neobar-space) focus:outline-none"
        >
          <ViewTransition name="page">{children}</ViewTransition>
        </main>
        <Footer />
      </body>
    </html>
  );
}
