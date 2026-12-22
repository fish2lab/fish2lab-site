/**
 * Verifies that public/_headers defines Cache-Control rules for static assets
 * (/_next/static/*, /images/*, /giscus-editorial.css) and allows Giscus CORS
 * for /giscus-editorial.css so Cloudflare Workers Static Assets serves them
 * cleanly on apex and subdomain hosts.
 *
 * Usage: node scripts/check-headers.mjs [path-to-_headers]
 */
import fs from "node:fs";
import path from "node:path";

const DEFAULT_HEADERS_PATH = "public/_headers";
const REQUIRED_CACHE_PATHS = [
  "/_next/static/*",
  "/images/*",
  "/giscus-editorial.css",
];
const GISCUS_CSS_PATH = "/giscus-editorial.css";
const EXPECTED_GISCUS_ORIGIN = "https://giscus.app";

/**
 * Parses a Cloudflare _headers file into a Map<routePath, Map<lowerHeaderName, value>>.
 */
function parseHeadersFile(content) {
  const rules = new Map();
  let currentPath = null;

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (/^\s+/.test(rawLine)) {
      if (!currentPath) continue;
      const colonIdx = trimmed.indexOf(":");
      if (colonIdx === -1) continue;
      const name = trimmed.slice(0, colonIdx).trim().toLowerCase();
      const value = trimmed.slice(colonIdx + 1).trim();
      if (!name) continue;
      rules.get(currentPath).set(name, value);
    } else {
      currentPath = trimmed;
      if (!rules.has(currentPath)) {
        rules.set(currentPath, new Map());
      }
    }
  }

  return rules;
}

const targetPath = process.argv[2] ?? DEFAULT_HEADERS_PATH;
const resolvedPath = path.resolve(targetPath);

if (!fs.existsSync(resolvedPath)) {
  console.error(`ERROR: Headers file not found at ${targetPath}`);
  process.exit(1);
}

const content = fs.readFileSync(resolvedPath, "utf8");
const rules = parseHeadersFile(content);
const failures = [];

for (const routePath of REQUIRED_CACHE_PATHS) {
  const headers = rules.get(routePath);
  if (!headers) {
    failures.push(`Missing route rule "${routePath}" in ${targetPath}`);
    continue;
  }

  const cacheControl = headers.get("cache-control");
  if (!cacheControl) {
    failures.push(
      `Route rule "${routePath}" in ${targetPath} is missing a Cache-Control header`,
    );
  }
}

const giscusHeaders = rules.get(GISCUS_CSS_PATH);
if (giscusHeaders) {
  const allowOrigin = giscusHeaders.get("access-control-allow-origin");
  if (allowOrigin !== EXPECTED_GISCUS_ORIGIN) {
    failures.push(
      `Route rule "${GISCUS_CSS_PATH}" in ${targetPath} must set Access-Control-Allow-Origin: ${EXPECTED_GISCUS_ORIGIN} (found: ${allowOrigin ?? "<missing>"})`,
    );
  }
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`ERROR: ${failure}`);
  }
  process.exit(1);
}

console.log(
  `OK: ${targetPath} defines Cache-Control for ${REQUIRED_CACHE_PATHS.join(", ")} and Access-Control-Allow-Origin: ${EXPECTED_GISCUS_ORIGIN} for ${GISCUS_CSS_PATH}`,
);
