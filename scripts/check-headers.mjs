/**
 * Verifies that public/_headers defines required security headers on /*
 * and Cache-Control rules for both /_next/static/* and /images/* so
 * Cloudflare Workers Static Assets serves static assets with explicit
 * security and browser caching headers.
 *
 * Usage: node scripts/check-headers.mjs [path-to-_headers]
 */
import fs from "node:fs";
import path from "node:path";

const DEFAULT_HEADERS_PATH = "public/_headers";
const REQUIRED_CACHE_PATHS = ["/_next/static/*", "/images/*"];
const REQUIRED_SECURITY_PATH = "/*";
const REQUIRED_SECURITY_HEADERS = [
  "x-content-type-options",
  "referrer-policy",
  "x-frame-options",
  "permissions-policy",
  "content-security-policy",
];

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

const securityHeaders = rules.get(REQUIRED_SECURITY_PATH);
if (!securityHeaders) {
  failures.push(
    `Missing route rule "${REQUIRED_SECURITY_PATH}" in ${targetPath}`,
  );
} else {
  for (const headerName of REQUIRED_SECURITY_HEADERS) {
    if (!securityHeaders.get(headerName)) {
      failures.push(
        `Route rule "${REQUIRED_SECURITY_PATH}" in ${targetPath} is missing a ${headerName} header`,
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

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`ERROR: ${failure}`);
  }
  process.exit(1);
}

console.log(
  `OK: ${targetPath} defines required security headers on ${REQUIRED_SECURITY_PATH} and Cache-Control for ${REQUIRED_CACHE_PATHS.join(", ")}`,
);
