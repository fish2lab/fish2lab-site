/**
 * Verifies that public/_headers defines:
 * - Required security headers (Strict-Transport-Security with a positive
 *   max-age, X-Content-Type-Options, Referrer-Policy, X-Frame-Options,
 *   Permissions-Policy, and Content-Security-Policy) on the global /* rule
 * - Cache-Control rules for static assets (/_next/static/*, /images/*,
 *   /giscus-editorial.css) so Cloudflare Workers Static Assets serves them
 *   cleanly on apex and subdomain hosts
 * - Access-Control-Allow-Origin for Giscus on /giscus-editorial.css
 *
 * Usage: node scripts/check-headers.mjs [path-to-_headers]
 */
import fs from "node:fs";
import path from "node:path";

const DEFAULT_HEADERS_PATH = "public/_headers";
const GLOBAL_PATH = "/*";
const REQUIRED_SECURITY_HEADERS = [
  "x-content-type-options",
  "referrer-policy",
  "x-frame-options",
  "permissions-policy",
  "content-security-policy",
];
const REQUIRED_CACHE_PATHS = [
  "/_next/static/*",
  "/images/*",
  "/giscus-editorial.css",
];
const GISCUS_CSS_PATH = "/giscus-editorial.css";
const EXPECTED_GISCUS_ORIGIN = "https://giscus.app";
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

  for (const headerName of REQUIRED_SECURITY_HEADERS) {
    if (!globalHeaders.get(headerName)) {
      failures.push(
        `Route rule "${GLOBAL_PATH}" in ${targetPath} is missing a ${headerName} header`,
      );
    }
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
  `OK: ${targetPath} defines required security headers (including Strict-Transport-Security) on ${GLOBAL_PATH}, Cache-Control for ${REQUIRED_CACHE_PATHS.join(", ")}, and Access-Control-Allow-Origin: ${EXPECTED_GISCUS_ORIGIN} for ${GISCUS_CSS_PATH}`,
);
