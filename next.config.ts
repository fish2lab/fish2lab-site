import fs from "node:fs";
import path from "node:path";

import type { NextConfig } from "next";

import { COLLECTION_SITES, SUKIMA_SITE, sukimaHostPattern, subdomainHostPattern } from "./src/lib/routes";

type Collection = keyof typeof COLLECTION_SITES;
const collections = Object.keys(COLLECTION_SITES) as Collection[];

/**
 * Top-level route segments, read off `src/app` at build time.
 *
 * The subdomain rewrite below has to leave these alone, and hand-listing them
 * would rot the first time a page is added — so the list is derived. Route
 * groups `(group)` are traversed because they omit themselves from the URL;
 * private folders, parallel routes, and dynamic segments are skipped because
 * none of them claim a literal first segment.
 */
function topLevelRoutes(dir = path.join(process.cwd(), "src/app")): string[] {
  const routes: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (/^\(.+\)$/.test(entry.name)) {
      routes.push(...topLevelRoutes(path.join(dir, entry.name)));
    } else if (!/^[_@[]/.test(entry.name)) {
      routes.push(entry.name);
    }
  }
  return Array.from(new Set(routes)).sort();
}

/**
 * Source pattern for a collection's entry short-URL: any single path segment
 * that is not already a route of its own and has no file extension.
 *
 * `[^/.]+` is what keeps `/favicon.ico`, `/icon.png` and friends out — the
 * dot disqualifies them — and the lookahead covers the extensionless pages,
 * `/about` and `/friends` among them, so the whole site stays reachable from
 * every subdomain. `_next` is in there for the same reason.
 */
function entrySource(): string {
  const reserved = [...topLevelRoutes(), "_next"].join("|");
  return `/:slug((?!(?:${reserved})(?:/|$))[^/.]+)`;
}

const isDev = process.env.NODE_ENV === "development";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "frame-src https://giscus.app",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
  ...(!isDev
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains",
        },
      ]
    : []),
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  // Page-to-page crossfades come from React's <ViewTransition> in the root
  // layout. Since Next 16.4 the App Router supports it with no config flag
  // (the old `experimental.viewTransition` is gone and fails type check).
  poweredByHeader: false,

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: SECURITY_HEADERS,
      },
    ];
  },

  async rewrites() {
    const slugSource = entrySource();

    /**
     * All of this is `beforeFiles` on purpose.
     *
     * `afterFiles` would be the tidier home for the entry rule — it resolves
     * only once the filesystem has had its turn, which makes the exclusion
     * list above unnecessary. It also silently does nothing once deployed:
     * the Cloudflare worker honours `beforeFiles` and never reaches
     * `afterFiles`, so entry short-URLs 404 in production while working
     * perfectly under `next start`. Verified against `wrangler dev` — do not
     * move these back without re-checking there.
     */
    return {
      beforeFiles: [
        ...collections.flatMap((collection) => {
          const has = [
            { type: "host" as const, value: subdomainHostPattern(collection) },
          ];
          const { basePath } = COLLECTION_SITES[collection];

          return [
            // The subdomain's front door: portfolio.fish2lab.com → /portfolio
            { source: "/", has, destination: basePath },
            // Each canonical host owns its own crawler policy and sitemap. A
            // sitemap may only claim URLs on its own host, so these cannot all
            // fall through to the apex metadata routes.
            {
              source: "/robots.txt",
              has,
              destination: `${basePath}/robots.txt`,
            },
            {
              source: "/sitemap.xml",
              has,
              destination: `${basePath}/sitemap.xml`,
            },
            // …and an entry: portfolio.fish2lab.com/creating-blue-skies
            { source: slugSource, has, destination: `${basePath}/:slug` },
          ];
        }),
        // 制品区（隙间月影）的固定页面。它不是条目集合，上面那套 `/:slug`
        // 短链接不适用，于是路由一条条写出来。
        ...(() => {
          const has = [
            { type: "host" as const, value: sukimaHostPattern() },
          ];
          const base = SUKIMA_SITE.basePath;

          return [
            { source: "/", has, destination: base },
            { source: "/robots.txt", has, destination: `${base}/robots.txt` },
            { source: "/sitemap.xml", has, destination: `${base}/sitemap.xml` },
            { source: "/artwork/:id", has, destination: `${base}/artwork/:id` },
            { source: "/digital/:id", has, destination: `${base}/digital/:id` },
            { source: "/buy", has, destination: `${base}/buy` },
            { source: "/giclee", has, destination: `${base}/giclee` },
            { source: "/about", has, destination: `${base}/about` },
          ];
        })(),
      ],
    };
  },

  /**
   * The photography section used to live at /photography; the portfolio
   * rename moved it. Canonical URLs (the subdomain form) never changed, but
   * anything that shared the old apex path still lands.
   */
  async redirects() {
    return [
      // The bare root gets its own rule: on the Worker an empty `:path*`
      // is not substituted, and www.fish2lab.com/ was sent to the literal
      // https://fish2lab.com/:path* — a 404.
      {
        source: "/",
        has: [{ type: "host", value: "www\\.fish2lab\\.com" }],
        destination: "https://fish2lab.com/",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "www\\.fish2lab\\.com" }],
        destination: "https://fish2lab.com/:path*",
        permanent: true,
      },
      { source: "/photography", destination: "/portfolio", permanent: true },
      {
        source: "/photography/:path+",
        destination: "/portfolio/:path+",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
