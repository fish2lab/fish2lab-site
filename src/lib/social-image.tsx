import { readFile } from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";

import { SITE_AUTHOR, SITE_VISION } from "@/lib/site";

/* next/image cannot render inside ImageResponse's Satori tree. */
/* eslint-disable @next/next/no-img-element */

export const SOCIAL_IMAGE_ALT =
  "fish²lab — photography, research and writing by Silas Su";
export const SOCIAL_IMAGE_SIZE = { width: 1200, height: 630 };
export const SOCIAL_IMAGE_CONTENT_TYPE = "image/png";

/* Satori cannot resolve CSS custom properties; mirror @theme in src/app/globals.css. */
const SOCIAL_PALETTE = {
  paper: "#faf8f4", // --color-paper
  ink: "#26231f", // --color-ink
  inkSoft: "#5a544c", // --color-ink-soft
  muted: "#696259", // --color-muted
  accent: "#b71c1c", // --color-accent
} as const;

/* Satori requires uncompressed TTF/OTF buffers and cannot resolve CSS custom
   properties. Gelasio and Ubuntu Mono load as static Latin TTFs, while
   NotoSerifSC-AuthorSubset.ttf holds only the glyphs for SITE_AUTHOR.nameZh
   so CJK renders without tofu boxes or bloating the Cloudflare Workers bundle. */
const FONTS_DIR = path.join(process.cwd(), "src/assets/fonts");

export async function createSocialImage() {
  const [mark, gelasioFont, ubuntuMonoFont, notoSerifScFont] =
    await Promise.all([
      readFile(path.join(process.cwd(), "public/images/mark/whale-fish_640.png")),
      readFile(path.join(FONTS_DIR, "Gelasio-Regular.ttf")),
      readFile(path.join(FONTS_DIR, "UbuntuMono-Regular.ttf")),
      readFile(path.join(FONTS_DIR, "NotoSerifSC-AuthorSubset.ttf")),
    ]);

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: SOCIAL_PALETTE.paper,
        color: SOCIAL_PALETTE.ink,
        padding: "72px 84px",
        fontFamily: '"Gelasio", "Noto Serif SC", serif',
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          maxWidth: 760,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            fontSize: 82,
            lineHeight: 0.9,
            letterSpacing: "-0.02em",
          }}
        >
          <span>fish</span>
          <span
            style={{
              fontSize: 34,
              lineHeight: 1,
              letterSpacing: 0,
              color: SOCIAL_PALETTE.accent,
              marginTop: 2,
              marginLeft: 1,
              marginRight: 1,
            }}
          >
            2
          </span>
          <span>lab</span>
        </div>
        <div
          style={{
            display: "flex",
            width: 92,
            height: 3,
            margin: "28px 0 30px",
            background: SOCIAL_PALETTE.accent,
          }}
        />
        <div
          style={{
            display: "flex",
            fontSize: 34,
            lineHeight: 1.25,
            color: SOCIAL_PALETTE.inkSoft,
          }}
        >
          {SITE_VISION}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 48,
            fontFamily: '"Ubuntu Mono", "Noto Serif SC", monospace',
            fontSize: 19,
            letterSpacing: "3px",
            textTransform: "uppercase",
            color: SOCIAL_PALETTE.muted,
          }}
        >
          {SITE_AUTHOR.name} · {SITE_AUTHOR.nameZh}
        </div>
      </div>
      <img
        src={`data:image/png;base64,${mark.toString("base64")}`}
        width={250}
        height={250}
        alt=""
        style={{ objectFit: "contain" }}
      />
    </div>,
    {
      ...SOCIAL_IMAGE_SIZE,
      fonts: [
        { name: "Gelasio", data: gelasioFont, style: "normal", weight: 400 },
        {
          name: "Ubuntu Mono",
          data: ubuntuMonoFont,
          style: "normal",
          weight: 400,
        },
        {
          name: "Noto Serif SC",
          data: notoSerifScFont,
          style: "normal",
          weight: 400,
        },
      ],
    },
  );
}
