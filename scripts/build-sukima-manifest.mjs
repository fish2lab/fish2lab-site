/**
 * Scans Sukima image directories under public/images/sukima, converts any
 * unconverted artwork JPEGs to WebP, generates responsive WebP width variants
 * (`_320`, `_640`, `_960`), and writes src/lib/sukima/images.generated.ts.
 *
 * Customer digital downloads (`.png` / `.jpg` under public/images/sukima/digital)
 * are never touched or downscaled — only `.webp` previews are processed there.
 *
 * Run after adding or replacing Sukima images:  npm run sukima:manifest
 */
import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

const ROOT = "public/images/sukima";
const OUT = "src/lib/sukima/images.generated.ts";

/** Responsive widths generated for Sukima images, ascending. */
const STEPS = [320, 640, 960];

/** Directories to scan. Only `artworks` converts `.jpg`/`.jpeg` to `.webp`. */
const DIRS = [
  { name: "artworks", convertJpeg: true },
  { name: "giclee", convertJpeg: false },
  { name: "digital", convertJpeg: false },
];

const isVariant = (file) => /_(320|640|960)\.webp$/.test(file);
const isJpeg = (file) => /\.(jpe?g)$/i.test(file);
const byNatural = (a, b) => a.localeCompare(b, undefined, { numeric: true });

const images = {};

for (const { name: subdir, convertJpeg } of DIRS) {
  const dir = path.join(ROOT, subdir);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;

  if (convertJpeg) {
    const jpegs = fs.readdirSync(dir).filter(isJpeg).sort(byNatural);
    for (const file of jpegs) {
      const stem = file.replace(/\.(jpe?g)$/i, "");
      const webpPath = path.join(dir, `${stem}.webp`);
      if (!fs.existsSync(webpPath)) {
        await sharp(path.join(dir, file)).webp({ quality: 82 }).toFile(webpPath);
        console.log(`  + ${subdir}/${stem}.webp (from ${file})`);
      }
    }
  }

  const originals = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".webp") && !isVariant(file))
    .sort(byNatural);

  for (const file of originals) {
    const stem = file.replace(/\.webp$/, "");
    const base = `/images/sukima/${subdir}/${stem}`;
    const filePath = path.join(dir, file);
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
      console.log(`  + ${subdir}/${stem}_${step}.webp`);
    }

    const present = new Set(fs.readdirSync(dir));
    const candidates = STEPS.filter((step) => step < width).map((step) =>
      present.has(`${stem}_${step}.webp`)
        ? `${base}_${step}.webp ${step}w`
        : null,
    );
    candidates.push(`${base}.webp ${width}w`);

    const src = `${base}.webp`;
    images[src] = {
      src,
      srcSet: candidates.filter(Boolean).join(", "),
      width,
      height,
    };
  }
}

const lines = [
  "/**",
  " * Generated from public/images/sukima by scripts/build-sukima-manifest.mjs.",
  " * Do not edit by hand — re-run `npm run sukima:manifest` instead.",
  " */",
  "",
  "export type SukimaImage = {",
  "  src: string;",
  "  srcSet: string;",
  "  width: number;",
  "  height: number;",
  "};",
  "",
  "export const SUKIMA_IMAGES: Record<string, SukimaImage> = {",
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
  "export function getSukimaSrcSet(src: string): string | undefined {",
  "  return SUKIMA_IMAGES[src]?.srcSet;",
  "}",
  "",
);

fs.writeFileSync(OUT, lines.join("\n"));
console.log(`wrote ${OUT} — ${Object.keys(images).length} images`);
