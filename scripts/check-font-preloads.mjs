#!/usr/bin/env node
/**
 * Regression check for route-scoped font preloads:
 * - RootLayout (src/app/layout.tsx) must not load Gelasio or Ubuntu_Mono.
 * - No route or CSS bundle may preload or load Ubuntu_Mono weight 700.
 * - All Sukima routes (/sukima, /sukima/*) must emit at most 3 font preloads
 *   (Inter, DM_Mono 400, DM_Mono 500).
 * - Main-site routes must emit at most 2 layout font preloads (Gelasio normal,
 *   Ubuntu_Mono 400), or 3 on `/` which also loads Geist_Mono.
 *
 * Usage: node scripts/check-font-preloads.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const NEXT_DIR = path.join(ROOT, ".next");
const APP_DIR = path.join(NEXT_DIR, "server/app");
const CSS_DIR = path.join(NEXT_DIR, "static/chunks");

function collectHtmlFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectHtmlFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      results.push(full);
    }
  }
  return results.sort();
}

function buildFontFaceMap() {
  const map = new Map();
  const ubuntu700Files = [];
  if (!fs.existsSync(CSS_DIR)) return { map, ubuntu700Files };

  for (const file of fs.readdirSync(CSS_DIR)) {
    if (!file.endsWith(".css")) continue;
    const css = fs.readFileSync(path.join(CSS_DIR, file), "utf8");
    for (const match of css.matchAll(/@font-face\{([^}]+)\}/g)) {
      const block = match[1];
      const family = (block.match(/font-family:([^;]+)/)?.[1] ?? "")
        .replace(/["']/g, "")
        .trim();
      const style = (block.match(/font-style:([^;]+)/)?.[1] ?? "normal").trim();
      const weight = (block.match(/font-weight:([^;]+)/)?.[1] ?? "400").trim();
      for (const urlMatch of block.matchAll(/url\(([^)]+\.woff2)\)/g)) {
        const woff2 = path.basename(urlMatch[1].replace(/["']/g, ""));
        const info = { family, style, weight };
        map.set(woff2, info);
        if (family === "Ubuntu Mono" && weight === "700") {
          ubuntu700Files.push({ cssFile: file, woff2 });
        }
      }
    }
  }

  return { map, ubuntu700Files };
}

function extractFontPreloads(html) {
  const preloads = [];
  for (const match of html.matchAll(/<link\b[^>]*>/g)) {
    const tag = match[0];
    if (!/\brel=["']preload["']/.test(tag) || !/\bas=["']font["']/.test(tag)) {
      continue;
    }
    const href = tag.match(/\bhref=["']([^"']+)["']/)?.[1] ?? "";
    preloads.push(path.basename(href));
  }
  return preloads;
}

const failures = [];

// 1. Source invariants
const rootLayoutPath = path.join(ROOT, "src/app/layout.tsx");
const rootLayoutSrc = fs.readFileSync(rootLayoutPath, "utf8");
if (/\bGelasio\b/.test(rootLayoutSrc) || /\bUbuntu_Mono\b/.test(rootLayoutSrc)) {
  failures.push(
    "src/app/layout.tsx must not load Gelasio or Ubuntu_Mono (scope main-site fonts to src/app/(main)/layout.tsx).",
  );
}

// 2. Build output invariants
if (!fs.existsSync(APP_DIR)) {
  console.error(
    "ERROR: .next/server/app not found — run `npm run build` before `npm run check:fonts`.",
  );
  process.exit(1);
}

const { map: fontMap, ubuntu700Files } = buildFontFaceMap();
for (const hit of ubuntu700Files) {
  failures.push(
    `Unused Ubuntu Mono weight 700 found in ${hit.cssFile} (${hit.woff2}).`,
  );
}

const sukimaHtmlFiles = [
  path.join(APP_DIR, "sukima.html"),
  ...collectHtmlFiles(path.join(APP_DIR, "sukima")),
].filter((fp) => fs.existsSync(fp));

if (sukimaHtmlFiles.length === 0) {
  failures.push("No prerendered Sukima HTML files found under .next/server/app/sukima.");
}

for (const fp of sukimaHtmlFiles) {
  const rel = path.relative(APP_DIR, fp);
  const preloads = extractFontPreloads(fs.readFileSync(fp, "utf8"));
  if (preloads.length > 3) {
    failures.push(
      `Sukima route ${rel} emits ${preloads.length} font preloads (expected <= 3): ${preloads.join(", ")}`,
    );
  }
  for (const woff2 of preloads) {
    const info = fontMap.get(woff2);
    if (info && (info.family === "Gelasio" || info.family === "Ubuntu Mono")) {
      failures.push(
        `Sukima route ${rel} preloads main-site font ${info.family} (${info.style}, ${info.weight}): ${woff2}`,
      );
    }
  }
}

const allHtmlFiles = collectHtmlFiles(APP_DIR);
for (const fp of allHtmlFiles) {
  const rel = path.relative(APP_DIR, fp);
  const preloads = extractFontPreloads(fs.readFileSync(fp, "utf8"));
  for (const woff2 of preloads) {
    const info = fontMap.get(woff2);
    if (info && info.family === "Ubuntu Mono" && info.weight === "700") {
      failures.push(`Route ${rel} preloads Ubuntu Mono weight 700 (${woff2}).`);
    }
  }
}

const mainChecks = [
  { file: "index.html", route: "/", expectedMax: 3 },
  { file: "blog.html", route: "/blog", expectedMax: 2 },
];

for (const { file, route, expectedMax } of mainChecks) {
  const fp = path.join(APP_DIR, file);
  if (!fs.existsSync(fp)) {
    failures.push(`Missing prerendered HTML for ${route}: ${file}`);
    continue;
  }
  const preloads = extractFontPreloads(fs.readFileSync(fp, "utf8"));
  if (preloads.length > expectedMax) {
    failures.push(
      `Main-site route ${route} emits ${preloads.length} font preloads (expected <= ${expectedMax}): ${preloads.join(", ")}`,
    );
  }
}

if (failures.length > 0) {
  console.error("Font preload regression check FAILED:");
  for (const f of failures) {
    console.error("  -", f);
  }
  process.exit(1);
}

console.log(
  `OK: Font preload check passed (${sukimaHtmlFiles.length} Sukima HTML files <= 3 preloads, / <= 3, /blog <= 2, 0 Ubuntu Mono 700).`,
);
