"use client";

import { useEffect } from "react";

/**
 * The Chinese fallback for readers without Songti SC (Windows, Android,
 * Linux). Self-hosted from our own origin — no request reaches Google at
 * runtime, which is what a reader in China needs.
 *
 * It is imported after the load event rather than from the layout because the
 * ~200 @font-face rules alone are 186 KB of CSS, and a stylesheet in the
 * layout blocks first paint on every page. The slices always swapped in late
 * (`display: swap`); now their index does too, and it stays out of the way of
 * the page's own lead photograph.
 */
export function ZhFont() {
  useEffect(() => {
    const load = () =>
      import("./zh-font-faces").then(
        ({ ZH_FONT_FAMILY }) =>
          document.documentElement.style.setProperty("--font-noto-serif-sc", ZH_FONT_FAMILY),
        // Offline or a stale deploy: the system serif stays, nothing breaks.
        () => {},
      );

    if (document.readyState === "complete") {
      load();
      return;
    }
    window.addEventListener("load", load, { once: true });
    return () => window.removeEventListener("load", load);
  }, []);

  return null;
}
