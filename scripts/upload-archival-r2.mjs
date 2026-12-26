/**
 * Uploads archival originals from `public/images/` to Cloudflare R2 while
 * preserving their relative object keys (`images/series/...` and
 * `images/sukima/digital/...`).
 *
 * - Full-size (>2560px) series `.webp` originals are uploaded with
 *   `Content-Disposition: inline` and immutable cache headers so new-tab
 *   viewing works identically to static assets.
 * - Sukima archival downloads (`.png`, `.jpg`, `.jpeg`) are uploaded with
 *   `Content-Disposition: attachment; filename="<name>"` because browsers
 *   ignore the HTML `download` attribute on cross-origin links.
 *
 * Typical release workflow for new series or Sukima artwork:
 *   1. Place originals in `public/images/series/<slug>/` or `public/images/sukima/digital/`.
 *   2. Run `npm run series:manifest` to generate local `_800`/`_1600`/`_2560`
 *      previews and record full-size dimensions + R2 URLs in the manifest.
 *   3. Preview uploads with `npm run assets:upload -- --dry-run`.
 *   4. Upload to R2 (and optionally prune local originals):
 *        npm run assets:upload -- --bucket fish2lab-assets --prune
 *   5. Commit only lightweight previews and updated manifest/offer URLs.
 *
 * Options:
 *   --bucket <name>   R2 bucket name (default: $R2_BUCKET or "fish2lab-assets")
 *   --dry-run         Print wrangler commands without uploading or deleting
 *   --prune           Delete each local archival original after successful upload
 *   --path <file>     Upload specific file(s) instead of scanning public/images/
 *   -h, --help        Show this help message
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

const PUBLIC_DIR = "public";
const SERIES_ROOT = path.join(PUBLIC_DIR, "images/series");
const SUKIMA_DIGITAL_ROOT = path.join(PUBLIC_DIR, "images/sukima/digital");
const MAX_ORIGINAL = 2560;
const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
const VARIANT_RE = /_(800|1200|1600|2000|2560)\.webp$/;
const SUKIMA_ARCHIVAL_EXTS = new Set([".png", ".jpg", ".jpeg"]);

const MIME_TYPES = {
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

function parseArgs(argv) {
  const opts = {
    bucket: process.env.R2_BUCKET || "fish2lab-assets",
    dryRun: false,
    prune: false,
    paths: [],
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--prune") {
      opts.prune = true;
    } else if (arg === "--bucket") {
      const value = argv[++i];
      if (!value) throw new Error("--bucket requires a value");
      opts.bucket = value;
    } else if (arg.startsWith("--bucket=")) {
      opts.bucket = arg.slice("--bucket=".length);
    } else if (arg === "--path") {
      const value = argv[++i];
      if (!value) throw new Error("--path requires a file path");
      opts.paths.push(value);
    } else if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

function toObjectKey(localPath) {
  const rel = path.relative(PUBLIC_DIR, localPath).split(path.sep).join("/");
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path must live under ${PUBLIC_DIR}/: ${localPath}`);
  }
  return rel;
}

function classifyUpload(localPath) {
  const key = toObjectKey(localPath);
  const ext = path.extname(localPath).toLowerCase();
  const contentType = MIME_TYPES[ext];
  if (!contentType) {
    throw new Error(`Unsupported archival file extension: ${localPath}`);
  }

  const isSukima = key.startsWith("images/sukima/digital/");
  const filename = path.basename(localPath);
  const contentDisposition = isSukima
    ? `attachment; filename="${filename}"`
    : "inline";

  return {
    localPath,
    key,
    bytes: fs.statSync(localPath).size,
    contentType,
    contentDisposition,
    cacheControl: IMMUTABLE_CACHE,
  };
}

async function discoverArchivalFiles() {
  const targets = [];

  if (fs.existsSync(SERIES_ROOT)) {
    for (const id of fs.readdirSync(SERIES_ROOT).sort()) {
      const dir = path.join(SERIES_ROOT, id);
      if (!fs.statSync(dir).isDirectory()) continue;

      const candidates = fs
        .readdirSync(dir)
        .filter(
          (file) =>
            file.endsWith(".webp") &&
            !VARIANT_RE.test(file) &&
            !file.startsWith("cover"),
        )
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      for (const file of candidates) {
        const filePath = path.join(dir, file);
        const { width } = await sharp(filePath).metadata();
        if (width && width > MAX_ORIGINAL) {
          targets.push(classifyUpload(filePath));
        }
      }
    }
  }

  if (fs.existsSync(SUKIMA_DIGITAL_ROOT)) {
    const files = fs
      .readdirSync(SUKIMA_DIGITAL_ROOT)
      .filter((file) =>
        SUKIMA_ARCHIVAL_EXTS.has(path.extname(file).toLowerCase()),
      )
      .sort();

    for (const file of files) {
      targets.push(classifyUpload(path.join(SUKIMA_DIGITAL_ROOT, file)));
    }
  }

  return targets;
}

function formatMiB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      [
        "Usage: node scripts/upload-archival-r2.mjs [options]",
        "",
        "Options:",
        "  --bucket <name>   R2 bucket name (default: $R2_BUCKET or fish2lab-assets)",
        "  --dry-run         Print wrangler commands without uploading or deleting",
        "  --prune           Delete local archival originals after successful upload",
        "  --path <file>     Upload specific file(s) under public/ (repeatable)",
        "  -h, --help        Show this help message",
      ].join("\n"),
    );
    return;
  }

  const targets =
    opts.paths.length > 0
      ? opts.paths.map((p) => classifyUpload(p))
      : await discoverArchivalFiles();

  if (targets.length === 0) {
    console.log("No local archival originals found under public/images/.");
    return;
  }

  const totalBytes = targets.reduce((sum, item) => sum + item.bytes, 0);
  console.log(
    `${opts.dryRun ? "[dry-run] " : ""}Found ${targets.length} archival file(s) (${formatMiB(totalBytes)}) for R2 bucket "${opts.bucket}"`,
  );

  for (const item of targets) {
    const wranglerArgs = [
      "wrangler",
      "r2",
      "object",
      "put",
      `${opts.bucket}/${item.key}`,
      "--remote",
      "--file",
      item.localPath,
      "--content-type",
      item.contentType,
      "--content-disposition",
      item.contentDisposition,
      "--cache-control",
      item.cacheControl,
    ];

    if (opts.dryRun) {
      console.log(
        `  npx ${wranglerArgs.map((a) => (/\s|;/.test(a) ? JSON.stringify(a) : a)).join(" ")}  # ${formatMiB(item.bytes)}`,
      );
      continue;
    }

    console.log(`  ↑ ${item.key} (${formatMiB(item.bytes)})`);
    const result = spawnSync("npx", wranglerArgs, { stdio: "inherit" });
    if (result.status !== 0) {
      throw new Error(
        `Upload failed for ${item.localPath} (exit code ${result.status ?? "unknown"})`,
      );
    }

    if (opts.prune) {
      fs.unlinkSync(item.localPath);
      console.log(`  - pruned ${item.localPath}`);
    }
  }

  if (opts.dryRun && opts.prune) {
    console.log(
      "[dry-run] --prune would delete the listed local archival originals after upload.",
    );
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
