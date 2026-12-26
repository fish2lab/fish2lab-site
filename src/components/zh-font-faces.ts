"use client";

import { Noto_Serif_SC } from "next/font/google";

// Served as Google's ~100 unicode-range slices, so a page only downloads the
// slices for the characters it actually sets.
const notoSerifSC = Noto_Serif_SC({
  weight: ["400", "600"],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

export const ZH_FONT_FAMILY = notoSerifSC.style.fontFamily;
