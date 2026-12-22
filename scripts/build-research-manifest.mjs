/**
 * Recursively scans public/images/research for WebP originals, generates
 * responsive WebP width variants (`_480`, `_768`, `_1408`), and writes
 * src/lib/research-images.generated.ts.
 *
 * Research articles render inside `.article-grid` capped at `--measure-read`
 * (44rem / 704px on desktop, ~342px on 390px mobile), so `srcSet` and fallback
 * `src` cap at 1408px (2x desktop). Oversized originals remain on disk but are
 * omitted from `srcSet`.
 *
 * Run after adding or replacing research images:  npm run research:manifest
 */
import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

const ROOT = "public/images/research";
const OUT = "src/lib/research-images.generated.ts";

/** Responsive widths generated for research MDX images, ascending. */
const STEPS = [480, 768, 1408];
/** Widest width offered in `srcSet` and fallback `src`. */
const MAX_WIDTH = STEPS[STEPS.length - 1];

const VARIANT_RE = new RegExp(`_(${STEPS.join("|")})\\.webp$`);
const isVariant = (file) => VARIANT_RE.test(file);
const byNatural = (a, b) => a.localeCompare(b, undefined, { numeric: true });

function collectOriginals(dir) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return [];

  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => byNatural(a.name, b.name));

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectOriginals(fullPath));
    } else if (
      entry.isFile() &&
      entry.name.endsWith(".webp") &&
      !isVariant(entry.name)
    ) {
      results.push(fullPath);
    }
  }

  return results;
}

const images = {};
const originals = collectOriginals(ROOT);

for (const filePath of originals) {
  const dir = path.dirname(filePath);
  const file = path.basename(filePath);
  const stem = file.replace(/\.webp$/, "");
  const relDir = path
    .relative(ROOT, dir)
    .split(path.sep)
    .filter(Boolean)
    .join("/");
  const urlPrefix = relDir ? `/images/research/${relDir}` : "/images/research";
  const base = `${urlPrefix}/${stem}`;
  const originalKey = `${base}.webp`;

  const { width, height } = await sharp(filePath).metadata();
  if (!width || !height) {
    throw new Error(`Could not read dimensions for ${filePath}`);
  }

  for (const step of STEPS) {
    if (step >= width) continue;
    const variant = path.join(dir, `${stem}_${step}.webp`);
    if (fs.existsSync(variant)) continue;

    await sharp(filePath)
      .resize(step, null, { withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(variant);
    const relVariant = relDir
      ? `${relDir}/${stem}_${step}.webp`
      : `${stem}_${step}.webp`;
    console.log(`  + ${relVariant}`);
  }

  const present = new Set(fs.readdirSync(dir));
  const candidates = STEPS.filter((step) => step < width).map((step) =>
    present.has(`${stem}_${step}.webp`)
      ? `${base}_${step}.webp ${step}w`
      : null,
  );
  // Oversized originals stay on disk but out of srcSet; the steps above already
  // top out at MAX_WIDTH (1408px).
  if (width <= MAX_WIDTH) {
    candidates.push(`${base}.webp ${width}w`);
  }

  const fallbackStep = [...STEPS]
    .reverse()
    .find(
      (step) =>
        step <= MAX_WIDTH &&
        step < width &&
        present.has(`${stem}_${step}.webp`),
    );
  const src =
    width > MAX_WIDTH && fallbackStep
      ? `${base}_${fallbackStep}.webp`
      : originalKey;

  images[originalKey] = {
    src,
    srcSet: candidates.filter(Boolean).join(", "),
    width,
    height,
  };
}

const lines = [
  "/**",
  " * Generated from public/images/research by scripts/build-research-manifest.mjs.",
  " * Do not edit by hand — re-run `npm run research:manifest` instead.",
  " */",
  "",
  "export type ResearchImage = {",
  "  src: string;",
  "  srcSet: string;",
  "  width: number;",
  "  height: number;",
  "};",
  "",
  "export const RESEARCH_IMAGES: Record<string, ResearchImage> = {",
];

for (const key of Object.keys(images).sort()) {
  const img = images[key];
  lines.push(
    `  ${JSON.stringify(key)}: { src: ${JSON.stringify(img.src)}, srcSet: ${JSON.stringify(img.srcSet)}, width: ${img.width}, height: ${img.height} },`,
  );
}

lines.push(
  "};",
  "",
  "export function getResearchImage(src: string): ResearchImage | undefined {",
  "  return RESEARCH_IMAGES[src];",
  "}",
  "",
);

fs.writeFileSync(OUT, lines.join("\n"));
console.log(`wrote ${OUT} — ${Object.keys(images).length} images`);
