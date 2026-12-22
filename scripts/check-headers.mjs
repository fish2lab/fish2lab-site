/**
 * Verifies that public/_headers defines:
 * - Strict-Transport-Security with a positive max-age on the global /* rule
 * - Cache-Control rules for both /_next/static/* and /images/* so Cloudflare
 *   Workers Static Assets serves static assets with explicit browser caching headers.
 *
 * Usage: node scripts/check-headers.mjs [path-to-_headers]
 */
import fs from "node:fs";
import path from "node:path";

const DEFAULT_HEADERS_PATH = "public/_headers";
const GLOBAL_PATH = "/*";
const REQUIRED_CACHE_PATHS = ["/_next/static/*", "/images/*"];
const POSITIVE_MAX_AGE_RE = /(?:^|;)\s*max-age=[1-9]\d*(?:\s*;|\s*$)/i;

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

const globalHeaders = rules.get(GLOBAL_PATH);
if (!globalHeaders) {
  failures.push(`Missing route rule "${GLOBAL_PATH}" in ${targetPath}`);
} else {
  const hsts = globalHeaders.get("strict-transport-security");
  if (!hsts) {
    failures.push(
      `Route rule "${GLOBAL_PATH}" in ${targetPath} is missing a Strict-Transport-Security header`,
    );
  } else if (!POSITIVE_MAX_AGE_RE.test(hsts)) {
    failures.push(
      `Route rule "${GLOBAL_PATH}" in ${targetPath} has invalid Strict-Transport-Security (expected positive max-age): "${hsts}"`,
    );
  }
}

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

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`ERROR: ${failure}`);
  }
  process.exit(1);
}

console.log(
  `OK: ${targetPath} defines Strict-Transport-Security for ${GLOBAL_PATH} and Cache-Control for ${REQUIRED_CACHE_PATHS.join(", ")}`,
);
