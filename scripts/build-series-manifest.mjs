/**
 * Scans public/images/series and writes src/lib/series-frames.generated.ts.
 *
 * The diary export already ships responsive variants (`_800`, `_1600`), so the
 * gallery uses a plain srcset instead of next/image — no runtime image
 * optimisation is needed on the Worker at all.
 *
 * Frames that arrive as full-resolution medium-format originals (wider than
 * MAX_ORIGINAL = 2560px) get their missing preview steps generated here, use
 * the local `_2560.webp` variant as the gallery fallback `src`, and expose an
 * external `originalSrc` pointing to the Cloudflare R2 custom domain. Once the
 * full-size original has been uploaded to R2 and removed from `public/images/`,
 * re-running this script stays idempotent by preserving the recorded original
 * dimensions from the existing manifest.
 *
 * Run after adding or replacing frames:  npm run series:manifest
 */
import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

const ROOT = "public/images/series";
const OUT = "src/lib/series-frames.generated.ts";
const ASSETS_URL = (
  process.env.NEXT_PUBLIC_ASSETS_URL ||
  process.env.ASSETS_URL ||
  "https://assets.fish2lab.com"
).replace(/\/+$/, "");

/** Variants the srcset is built from, ascending. */
const STEPS = [800, 1200, 1600, 2000, 2560];
/** Widest original kept in static assets; anything larger is offloaded to R2. */
const MAX_ORIGINAL = STEPS[STEPS.length - 1];
/** Widest fallback `src` for crawlers, sitemaps, and non-srcset clients. */
const FALLBACK_MAX = 1600;

const VARIANT_RE = new RegExp(`_(${STEPS.join("|")})\\.webp$`);
const byNatural = (a, b) => a.localeCompare(b, undefined, { numeric: true });

/**
 * Reads previously recorded frame dimensions from the existing generated
 * manifest so offloaded frames (whose full-size `.webp` is no longer on disk)
 * retain their original dimensions and `originalSrc` across re-runs.
 */
function readExistingManifest(filePath) {
  const map = new Map();
  if (!fs.existsSync(filePath)) return map;

  let currentSeries = null;
  for (const line of fs.readFileSync(filePath, "utf8").split("\n")) {
    const seriesMatch = /^\s*"([^"]+)":\s*\[$/.exec(line);
    if (seriesMatch) {
      currentSeries = seriesMatch[1];
      continue;
    }
    if (!currentSeries) continue;

    const srcMatch = /src:\s*"([^"]+)"/.exec(line);
    const widthMatch = /width:\s*(\d+)/.exec(line);
    const heightMatch = /height:\s*(\d+)/.exec(line);
    if (!srcMatch || !widthMatch || !heightMatch) continue;

    const fileNameMatch = /fileName:\s*"([^"]+)"/.exec(line);
    const originalSrcMatch = /originalSrc:\s*"([^"]+)"/.exec(line);
    const refPath = fileNameMatch
      ? fileNameMatch[1]
      : originalSrcMatch
        ? originalSrcMatch[1]
        : srcMatch[1];
    const stem = path
      .basename(refPath, ".webp")
      .replace(new RegExp(`_(${STEPS.join("|")})$`), "");

    map.set(`${currentSeries}/${stem}`, {
      width: Number(widthMatch[1]),
      height: Number(heightMatch[1]),
      originalSrc: originalSrcMatch ? originalSrcMatch[1] : undefined,
    });
  }

  return map;
}

const existingFrames = readExistingManifest(OUT);
const series = {};

for (const id of fs.readdirSync(ROOT).sort()) {
  const dir = path.join(ROOT, id);
  if (!fs.statSync(dir).isDirectory()) continue;

  const files = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".webp") && !file.startsWith("cover"));

  const stemSet = new Set();
  for (const file of files) {
    const stem = VARIANT_RE.test(file)
      ? file.replace(VARIANT_RE, "")
      : file.replace(/\.webp$/, "");
    stemSet.add(stem);
  }
  const stems = [...stemSet].sort(byNatural);

  series[id] = [];

  for (const stem of stems) {
    const base = `/images/series/${id}/${stem}`;
    const originalPath = path.join(dir, `${stem}.webp`);

    if (fs.existsSync(originalPath)) {
      const { width, height } = await sharp(originalPath).metadata();

      // Fill in any missing steps smaller than the original.
      for (const step of STEPS) {
        if (step >= width) continue;
        const variant = path.join(dir, `${stem}_${step}.webp`);
        if (fs.existsSync(variant)) continue;

        await sharp(originalPath)
          .resize(step, null, { withoutEnlargement: true })
          .webp({ quality: 82 })
          .toFile(variant);
        console.log(`  + ${id}/${stem}_${step}.webp`);
      }

      // Re-scan now that steps may have been created above.
      const present = new Set(fs.readdirSync(dir));
      const presentSteps = STEPS.filter(
        (step) => step < width && present.has(`${stem}_${step}.webp`),
      );
      const candidates = presentSteps.map(
        (step) => `${base}_${step}.webp ${step}w`,
      );

      if (width <= MAX_ORIGINAL) {
        candidates.push(`${base}.webp ${width}w`);
      }

      const fallbackStep = [...presentSteps]
        .reverse()
        .find((step) => step <= FALLBACK_MAX);
      const src =
        width > FALLBACK_MAX && fallbackStep
          ? `${base}_${fallbackStep}.webp`
          : width > MAX_ORIGINAL
            ? `${base}_${presentSteps[presentSteps.length - 1] ?? MAX_ORIGINAL}.webp`
            : `${base}.webp`;

      series[id].push({
        fileName: `${stem}.webp`,
        src,
        ...(width > MAX_ORIGINAL
          ? { originalSrc: `${ASSETS_URL}${base}.webp` }
          : {}),
        srcSet: candidates.join(", "),
        width,
        height,
        portrait: height > width,
      });
      continue;
    }

    // Full-size original has been offloaded to R2; rebuild from local variants
    // while preserving the original dimensions recorded in the manifest.
    const present = new Set(fs.readdirSync(dir));
    const presentSteps = STEPS.filter((step) =>
      present.has(`${stem}_${step}.webp`),
    );
    if (presentSteps.length === 0) continue;

    const largestStep = presentSteps[presentSteps.length - 1];
    const fallbackStep =
      [...presentSteps].reverse().find((step) => step <= FALLBACK_MAX) ??
      largestStep;
    const srcSet = presentSteps
      .map((step) => `${base}_${step}.webp ${step}w`)
      .join(", ");
    const prev = existingFrames.get(`${id}/${stem}`);

    if (prev && prev.width > MAX_ORIGINAL) {
      series[id].push({
        fileName: `${stem}.webp`,
        src: `${base}_${fallbackStep}.webp`,
        originalSrc: `${ASSETS_URL}${base}.webp`,
        srcSet,
        width: prev.width,
        height: prev.height,
        portrait: prev.height > prev.width,
      });
    } else {
      const fallbackPath = path.join(dir, `${stem}_${largestStep}.webp`);
      const { width, height } = await sharp(fallbackPath).metadata();
      console.warn(
        `  ! ${id}/${stem}: missing original and prior manifest entry; falling back to ${largestStep}w metadata`,
      );
      series[id].push({
        fileName: `${stem}.webp`,
        src: `${base}_${fallbackStep}.webp`,
        srcSet,
        width,
        height,
        portrait: height > width,
      });
    }
  }
}

const lines = [
  "/**",
  " * Generated from public/images/series by scripts/build-series-manifest.mjs.",
  " * Widths come from the actual files so galleries reserve the right space.",
  " * Do not edit by hand — re-run `npm run series:manifest` instead.",
  " */",
  "",
  "export type Frame = {",
  "  src: string;",
  "  fileName: string;",
  "  originalSrc?: string;",
  "  srcSet: string;",
  "  width: number;",
  "  height: number;",
  "  portrait: boolean;",
  "};",
  "",
  "export const SERIES_FRAMES: Record<string, Frame[]> = {",
];

for (const [id, frames] of Object.entries(series)) {
  lines.push(`  ${JSON.stringify(id)}: [`);
  for (const f of frames) {
    const originalField = f.originalSrc
      ? ` originalSrc: ${JSON.stringify(f.originalSrc)},`
      : "";
    lines.push(
      `    { src: ${JSON.stringify(f.src)}, fileName: ${JSON.stringify(f.fileName)},${originalField} srcSet: ${JSON.stringify(f.srcSet)}, width: ${f.width}, height: ${f.height}, portrait: ${f.portrait} },`,
    );
  }
  lines.push("  ],");
}

lines.push("};", "");

fs.writeFileSync(OUT, lines.join("\n"));
console.log(
  `wrote ${OUT} — ${Object.keys(series).length} series, ${Object.values(series).flat().length} frames`,
);
