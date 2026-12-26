import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { SUKIMA_IMAGES, getSukimaSrcSet } from "../src/lib/sukima/images.generated.ts";
import { ASSETS_URL, artworkOffers, digitalOffers } from "../src/lib/sukima/offers.ts";

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("manifest covers all Sukima artwork, craft, and digital preview images on disk", () => {
  const entries = Object.entries(SUKIMA_IMAGES);
  assert.ok(entries.length >= 20, `Expected at least 20 manifest entries, got ${entries.length}`);

  for (const [key, img] of entries) {
    assert.equal(img.src, key);
    assert.ok(img.src.endsWith(".webp"), `Expected WebP canonical src for ${key}`);
    assert.ok(img.width > 0 && img.height > 0, `Invalid dimensions for ${key}`);
    assert.equal(getSukimaSrcSet(key), img.srcSet);

    const diskPath = path.join(ROOT, "public", img.src);
    assert.ok(fs.existsSync(diskPath), `Missing canonical asset on disk: ${img.src}`);

    const candidates = img.srcSet.split(",").map((s) => s.trim());
    assert.ok(candidates.length >= 2, `Expected multiple responsive widths for ${key}`);

    let prevW = 0;
    for (const candidate of candidates) {
      const m = candidate.match(/^(\/images\/sukima\/\S+\.webp)\s+(\d+)w$/);
      assert.ok(m, `Invalid srcSet candidate "${candidate}" for ${key}`);
      const [, url, widthStr] = m;
      const w = Number(widthStr);
      assert.ok(w > prevW, `srcSet widths must be strictly ascending for ${key}`);
      assert.ok(w <= img.width, `Variant width ${w} exceeds source width ${img.width} for ${key}`);
      prevW = w;
      assert.ok(fs.existsSync(path.join(ROOT, "public", url)), `Missing variant on disk: ${url}`);
    }
    assert.equal(prevW, img.width, `Largest srcSet candidate should match source width for ${key}`);
  }
});

test("artwork-004-original is converted to WebP and referenced in gallery.ts", () => {
  const gallerySrc = read("src/lib/sukima/gallery.ts");
  assert.ok(
    !gallerySrc.includes("artwork-004-original.jpg"),
    "gallery.ts must not reference unconverted artwork-004-original.jpg",
  );
  assert.ok(
    gallerySrc.includes("/images/sukima/artworks/artwork-004-original.webp"),
    "gallery.ts must reference /images/sukima/artworks/artwork-004-original.webp",
  );
  assert.ok(
    SUKIMA_IMAGES["/images/sukima/artworks/artwork-004-original.webp"],
    "Manifest must include /images/sukima/artworks/artwork-004-original.webp",
  );
  assert.ok(
    !fs.existsSync(path.join(ROOT, "public/images/sukima/artworks/artwork-004-original.jpg")),
    "Unconverted artwork-004-original.jpg should be removed",
  );
});

test("offers.ts stays Node-compatible and offloads high-res digital downloads to R2", () => {
  const expectedDownloadPaths = [
    "/images/sukima/digital/artwork-001.jpg",
    "/images/sukima/digital/Variant_B.png",
    "/images/sukima/digital/Variant_special.png",
    "/images/sukima/digital/artwork-003.png",
    "/images/sukima/digital/artwork-004.jpg",
    "/images/sukima/digital/artwork-005.png",
  ];

  const actualDownloads = Object.values(digitalOffers).flatMap((o) => o.downloads.map((d) => d.href));
  for (const relPath of expectedDownloadPaths) {
    const href = `${ASSETS_URL}${relPath}`;
    assert.ok(actualDownloads.includes(href), `Missing R2 digital download link: ${href}`);
    assert.ok(
      !fs.existsSync(path.join(ROOT, "public", relPath)),
      `Offloaded high-res download file should not remain in public/: ${relPath}`,
    );
    assert.equal(
      SUKIMA_IMAGES[relPath],
      undefined,
      `High-res download file ${relPath} must not be downscaled into the manifest`,
    );
  }

  // Every print & digital preview image referenced in offers.ts exists in the manifest.
  for (const offer of Object.values(artworkOffers)) {
    if (offer.image) {
      assert.ok(getSukimaSrcSet(offer.image.src), `Missing manifest entry for ${offer.image.src}`);
    }
    if (offer.variants) {
      assert.ok(getSukimaSrcSet(offer.variants.a.image.src), `Missing manifest entry for ${offer.variants.a.image.src}`);
      assert.ok(getSukimaSrcSet(offer.variants.b.image.src), `Missing manifest entry for ${offer.variants.b.image.src}`);
    }
  }
  for (const offer of Object.values(digitalOffers)) {
    for (const preview of offer.previews) {
      assert.ok(getSukimaSrcSet(preview.image.src), `Missing manifest entry for ${preview.image.src}`);
    }
  }
});

test("all targeted Sukima components pass srcSet and sizes to their images", () => {
  const targets = [
    { file: "src/components/sukima/gallery-row.tsx", minImgCount: 1 },
    { file: "src/components/sukima/artwork/VariantPicker.tsx", minImgCount: 1 },
    { file: "src/components/sukima/pages/GicleePage.tsx", minImgCount: 2 },
    { file: "src/components/sukima/artwork/ArtworkDetail.tsx", minImgCount: 2 },
    { file: "src/components/sukima/pages/GalleryPage.tsx", minImgCount: 1 },
    { file: "src/components/sukima/artwork/DigitalDetail.tsx", minImgCount: 2 },
  ];

  for (const { file, minImgCount } of targets) {
    const src = read(file);
    const srcSetMatches = src.match(/\bsrcSet\s*[:=]/g) ?? [];
    const sizesMatches = src.match(/\bsizes\s*[:=]/g) ?? [];
    assert.ok(
      srcSetMatches.length >= minImgCount,
      `${file} must pass srcSet (found ${srcSetMatches.length}, expected >= ${minImgCount})`,
    );
    assert.ok(
      sizesMatches.length >= minImgCount,
      `${file} must pass sizes (found ${sizesMatches.length}, expected >= ${minImgCount})`,
    );
  }
});

test("Lightbox keeps full-resolution image src without srcSet", () => {
  const src = read("src/components/sukima/pages/Lightbox.tsx");
  assert.ok(src.includes("src={image.src}"), "Lightbox must render image.src");
  assert.ok(!src.includes("srcSet"), "Lightbox should not pass srcSet so zoom uses full-resolution asset");
});

test("SweepReveal defers secondary image and assigns eager/high priority to only one image", () => {
  const src = read("src/components/sukima/woodcut/SweepReveal.tsx");
  assert.ok(src.includes("fromLoading"), "SweepReveal should compute fromLoading separately");
  assert.ok(src.includes("toLoading"), "SweepReveal should compute toLoading separately");
  assert.ok(src.includes("loadTo"), "SweepReveal should defer loading the secondary `to` image");
});

function readWebpDimensions(buf) {
  assert.equal(buf.toString("ascii", 0, 4), "RIFF", "Not a RIFF container");
  assert.equal(buf.toString("ascii", 8, 12), "WEBP", "Not a WebP file");
  const chunk = buf.toString("ascii", 12, 16);
  if (chunk === "VP8 ") {
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1,
    };
  }
  if (chunk === "VP8X") {
    return {
      width: 1 + buf.readUIntLE(24, 3),
      height: 1 + buf.readUIntLE(27, 3),
    };
  }
  throw new Error(`Unsupported WebP chunk: ${chunk}`);
}

test("Sukima woodcut grain tiles are 512x512 WebP and stay within byte budgets", () => {
  const assetsDir = path.join(ROOT, "src/components/sukima/woodcut/assets");
  const budgets = [
    { name: "grain-paper.webp", maxBytes: 12 * 1024 },
    { name: "grain-wall.webp", maxBytes: 8 * 1024 },
    { name: "grain-ink.webp", maxBytes: 6 * 1024 },
  ];

  let lightModeBytes = 0;
  for (const { name, maxBytes } of budgets) {
    const fp = path.join(assetsDir, name);
    assert.ok(fs.existsSync(fp), `Missing grain tile: ${name}`);
    const buf = fs.readFileSync(fp);
    const { width, height } = readWebpDimensions(buf);
    assert.equal(width, 512, `${name} width must be 512px, got ${width}px`);
    assert.equal(height, 512, `${name} height must be 512px, got ${height}px`);
    assert.ok(buf.length <= maxBytes, `${name} size ${buf.length} B exceeds budget ${maxBytes} B`);
    if (name !== "grain-ink.webp") lightModeBytes += buf.length;
  }

  assert.ok(
    lightModeBytes <= 20 * 1024,
    `Combined light-mode grain size ${lightModeBytes} B exceeds 20 KiB budget`,
  );
});
