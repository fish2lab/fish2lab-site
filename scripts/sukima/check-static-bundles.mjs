#!/usr/bin/env node
/**
 * Regression check:
 * 1. Ensures SukimaNav, the woodcut barrels, and all Sukima routes
 *    (/sukima, /sukima/artwork/[id], /sukima/about, /sukima/buy, /sukima/giclee,
 *    /sukima/digital/[id]) never pull `framer-motion` into their module graph or
 *    production client chunks.
 * 2. Ensures client components BuyPrefill.tsx and ArtworkDetail.tsx never import
 *    offers.ts, gallery.ts, or galleryTranslations.ts at runtime, and that
 *    /sukima/buy and /sukima/artwork/[id] client chunks never contain artworkOffers
 *    or gallery.ts catalog prose markers.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "src");

const MODULE_ENTRYPOINTS = [
  "src/components/sukima-nav.tsx",
  "src/app/(sukima)/sukima/layout.tsx",
  "src/app/(sukima)/sukima/page.tsx",
  "src/app/(sukima)/sukima/artwork/[id]/page.tsx",
  "src/components/sukima/woodcut/index.ts",
  "src/components/sukima/woodcut/motion.ts",
  "src/app/(sukima)/sukima/about/page.tsx",
  "src/app/(sukima)/sukima/buy/page.tsx",
  "src/app/(sukima)/sukima/giclee/page.tsx",
  "src/app/(sukima)/sukima/digital/[id]/page.tsx",
];

const RESOLVE_EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];

function resolveImport(fromFile, spec) {
  let base;
  if (spec.startsWith("@/")) {
    base = path.join(SRC, spec.slice(2));
  } else if (spec.startsWith(".")) {
    base = path.resolve(path.dirname(fromFile), spec);
  } else {
    return null; // external package
  }

  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;
  for (const ext of RESOLVE_EXTS) {
    const candidate = base + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  for (const ext of RESOLVE_EXTS) {
    const candidate = path.join(base, "index" + ext);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

const IMPORT_RE =
  /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;

function extractRuntimeSpecs(code) {
  // Strip block comments and line comments so commented examples don't trigger false positives.
  const stripped = code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");
  const specs = [];
  for (const match of stripped.matchAll(IMPORT_RE)) {
    specs.push(match[1]);
  }
  return specs;
}

const CATALOG_ISOLATED_CLIENTS = [
  "src/components/sukima/pages/BuyPrefill.tsx",
  "src/components/sukima/artwork/ArtworkDetail.tsx",
];

const FORBIDDEN_CATALOG_MODULES = new Set([
  path.join(ROOT, "src/lib/sukima/offers.ts"),
  path.join(ROOT, "src/lib/sukima/gallery.ts"),
  path.join(ROOT, "src/lib/sukima/galleryTranslations.ts"),
]);

function checkModuleGraph() {
  const failures = [];

  for (const relEntry of MODULE_ENTRYPOINTS) {
    const absEntry = path.join(ROOT, relEntry);
    const visited = new Set();
    const queue = [{ file: absEntry, trail: [relEntry] }];

    while (queue.length > 0) {
      const { file, trail } = queue.shift();
      if (visited.has(file)) continue;
      visited.add(file);

      const code = fs.readFileSync(file, "utf8");
      for (const spec of extractRuntimeSpecs(code)) {
        if (spec === "framer-motion" || spec.startsWith("framer-motion/")) {
          failures.push(`${trail.join(" -> ")} -> ${spec}`);
          continue;
        }
        const resolved = resolveImport(file, spec);
        if (resolved && !visited.has(resolved)) {
          queue.push({
            file: resolved,
            trail: [...trail, path.relative(ROOT, resolved)],
          });
        }
      }
    }
  }

  for (const relEntry of CATALOG_ISOLATED_CLIENTS) {
    const absEntry = path.join(ROOT, relEntry);
    const visited = new Set();
    const queue = [{ file: absEntry, trail: [relEntry] }];

    while (queue.length > 0) {
      const { file, trail } = queue.shift();
      if (visited.has(file)) continue;
      visited.add(file);

      const code = fs.readFileSync(file, "utf8");
      for (const spec of extractRuntimeSpecs(code)) {
        const resolved = resolveImport(file, spec);
        if (!resolved) continue;
        if (FORBIDDEN_CATALOG_MODULES.has(resolved)) {
          failures.push(
            `Client catalog isolation violation: ${trail.join(" -> ")} -> ${path.relative(ROOT, resolved)}`,
          );
          continue;
        }
        if (!visited.has(resolved)) {
          queue.push({
            file: resolved,
            trail: [...trail, path.relative(ROOT, resolved)],
          });
        }
      }
    }
  }

  return failures;
}

const FRAMER_MARKERS = [
  "framer-motion",
  "MotionGlobalConfig",
  "motion-dom",
  "MotionConfig",
  "whileHover",
  "data-framer-",
];

const CATALOG_PROSE_MARKERS = [
  // artworkOffers prose markers (src/lib/sukima/offers.ts)
  "为了重返幻想乡，夺回属于我的一切",
  "戴珍珠耳环的八云紫",
  "灰与绿的和谐：帕秋莉·诺蕾姬肖像",
  "Portrait of the Gap Sage",
  // gallery.ts / galleryTranslations.ts prose markers
  "惠斯勒（James McNeill Whistler）",
  "卡尔·斯皮茨韦格（Carl Spitzweg）",
  "弗拉戈纳尔（Jean-Honoré Fragonard）",
  "维米尔（Johannes Vermeer）",
  "委拉斯开兹（Velázquez）",
];

function checkBuildChunks() {
  const nextDir = path.join(ROOT, ".next");
  const appDir = path.join(nextDir, "server/app/sukima");
  if (!fs.existsSync(appDir)) {
    if (process.argv.includes("--require-build")) {
      return {
        failures: [".next/server/app/sukima not found — run `npm run build` first"],
        stats: {},
      };
    }
    return { failures: [], stats: null };
  }

  const routes = [
    { name: "/sukima", html: path.join(nextDir, "server/app/sukima.html"), checkFramer: true, checkCatalog: false },
    { name: "/sukima/about", html: path.join(appDir, "about.html"), checkFramer: true, checkCatalog: false },
    { name: "/sukima/buy", html: path.join(appDir, "buy.html"), checkFramer: true, checkCatalog: true },
    { name: "/sukima/giclee", html: path.join(appDir, "giclee.html"), checkFramer: true, checkCatalog: false },
  ];

  const artworkDir = path.join(appDir, "artwork");
  if (fs.existsSync(artworkDir)) {
    for (const file of fs.readdirSync(artworkDir).sort()) {
      if (file.endsWith(".html")) {
        const id = file.replace(/\.html$/, "");
        routes.push({
          name: `/sukima/artwork/${id}`,
          html: path.join(artworkDir, file),
          checkFramer: true,
          checkCatalog: true,
        });
      }
    }
  } else {
    routes.push({
      name: "/sukima/artwork/*",
      html: path.join(artworkDir, "001.html"),
      checkFramer: true,
      checkCatalog: true,
    });
  }

  const digitalDir = path.join(appDir, "digital");
  if (fs.existsSync(digitalDir)) {
    for (const file of fs.readdirSync(digitalDir).sort()) {
      if (file.endsWith(".html")) {
        const id = file.replace(/\.html$/, "");
        routes.push({
          name: `/sukima/digital/${id}`,
          html: path.join(digitalDir, file),
          checkFramer: true,
          checkCatalog: false,
        });
      }
    }
  }

  const failures = [];
  const stats = {};

  for (const route of routes) {
    if (!fs.existsSync(route.html)) {
      failures.push(`Missing prerendered HTML for ${route.name}: ${path.relative(ROOT, route.html)}`);
      continue;
    }
    const html = fs.readFileSync(route.html, "utf8");
    const chunks = [
      ...new Set(
        [...html.matchAll(/\/_next\/(static\/chunks\/[^"'\s>]+\.js)/g)].map(
          (m) => m[1],
        ),
      ),
    ];

    let totalRaw = 0;
    let totalGz = 0;

    for (const chunk of chunks) {
      const fp = path.join(nextDir, chunk);
      if (!fs.existsSync(fp)) continue;
      const buf = fs.readFileSync(fp);
      totalRaw += buf.length;
      totalGz += zlib.gzipSync(buf).length;
      const str = buf.toString("utf8");
      if (route.checkFramer) {
        const hit = FRAMER_MARKERS.find((marker) => str.includes(marker));
        if (hit) {
          failures.push(
            `Route ${route.name} loads chunk ${chunk} containing "${hit}"`,
          );
        }
      }
      if (route.checkCatalog) {
        const hit = CATALOG_PROSE_MARKERS.find((marker) => str.includes(marker));
        if (hit) {
          failures.push(
            `Route ${route.name} loads chunk ${chunk} containing catalog prose marker "${hit}"`,
          );
        }
      }
    }

    stats[route.name] = { chunks: chunks.length, totalRaw, totalGz };
  }

  return { failures, stats };
}

const graphFailures = checkModuleGraph();
const { failures: chunkFailures, stats } = checkBuildChunks();

if (graphFailures.length > 0) {
  console.error("Module-graph regression check FAILED:");
  for (const f of graphFailures) console.error("  -", f);
}

if (chunkFailures.length > 0) {
  console.error("Production bundle check FAILED:");
  for (const f of chunkFailures) console.error("  -", f);
}

if (graphFailures.length > 0 || chunkFailures.length > 0) {
  process.exit(1);
}

console.log(
  "Sukima bundle check PASSED (0 framer-motion leaks across all Sukima routes; 0 catalog leaks in client modules).",
);
if (stats) {
  console.log("Production client JS bundles:");
  for (const [route, info] of Object.entries(stats)) {
    console.log(
      `  ${route.padEnd(22)} ${String(info.chunks).padStart(2)} chunks | ${(info.totalRaw / 1024).toFixed(1)} KB raw | ${(info.totalGz / 1024).toFixed(1)} KB gzip`,
    );
  }
}
