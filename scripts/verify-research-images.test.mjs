import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  RESEARCH_IMAGES,
  getResearchImage,
} from "../src/lib/research-images.generated.ts";

const ROOT = process.cwd();
const STEPS = [480, 768, 1408];
const MAX_WIDTH = STEPS[STEPS.length - 1];
const VARIANT_RE = new RegExp(`_(${STEPS.join("|")})\\.webp$`);

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function collectOriginalResearchImages(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectOriginalResearchImages(fullPath));
    } else if (
      entry.isFile() &&
      entry.name.endsWith(".webp") &&
      !VARIANT_RE.test(entry.name)
    ) {
      const rel = path
        .relative(path.join(ROOT, "public"), fullPath)
        .split(path.sep)
        .join("/");
      results.push(`/${rel}`);
    }
  }
  return results.sort();
}

function extractResearchImageRefs(mdxSource) {
  const refs = new Set();
  for (const match of mdxSource.matchAll(
    /src=["'](\/images\/research\/[^"']+)["']/g,
  )) {
    refs.add(match[1]);
  }
  for (const match of mdxSource.matchAll(
    /!\[[^\]]*\]\((\/images\/research\/[^)\s]+)\)/g,
  )) {
    refs.add(match[1]);
  }
  return [...refs];
}

test("manifest covers every MDX image under content/research/ and every original on disk", () => {
  const mdxDir = path.join(ROOT, "content/research");
  const mdxFiles = fs
    .readdirSync(mdxDir)
    .filter((f) => f.endsWith(".mdx"))
    .sort();
  assert.ok(mdxFiles.length > 0, "Expected at least one research MDX file");

  const referenced = [];
  for (const file of mdxFiles) {
    const src = fs.readFileSync(path.join(mdxDir, file), "utf8");
    for (const imgPath of extractResearchImageRefs(src)) {
      referenced.push({ file, imgPath });
      const entry = getResearchImage(imgPath);
      assert.ok(
        entry,
        `Missing manifest entry for ${imgPath} referenced in content/research/${file}`,
      );
      assert.ok(
        fs.existsSync(path.join(ROOT, "public", imgPath)),
        `Missing original file on disk for ${imgPath}`,
      );
      assert.ok(
        fs.existsSync(path.join(ROOT, "public", entry.src)),
        `Missing fallback src on disk for ${entry.src}`,
      );
    }
  }
  assert.ok(
    referenced.length >= 13,
    `Expected at least 13 research MDX image references, found ${referenced.length}`,
  );

  const diskOriginals = collectOriginalResearchImages(
    path.join(ROOT, "public/images/research"),
  );
  assert.deepEqual(
    Object.keys(RESEARCH_IMAGES).sort(),
    diskOriginals,
    "RESEARCH_IMAGES keys should match all original WebP files under public/images/research/",
  );
});

test("every manifest entry has valid bounded src and strictly ascending srcSet <= 1408w", () => {
  const entries = Object.entries(RESEARCH_IMAGES);
  assert.ok(
    entries.length >= 13,
    `Expected at least 13 manifest entries, got ${entries.length}`,
  );

  for (const [key, img] of entries) {
    assert.ok(
      key.startsWith("/images/research/") && key.endsWith(".webp"),
      `Unexpected manifest key: ${key}`,
    );
    assert.equal(getResearchImage(key), img);
    assert.ok(img.width > 0 && img.height > 0, `Invalid dimensions for ${key}`);

    const srcDiskPath = path.join(ROOT, "public", img.src);
    assert.ok(
      fs.existsSync(srcDiskPath),
      `Missing fallback src on disk: ${img.src}`,
    );

    if (img.width > MAX_WIDTH) {
      assert.match(
        img.src,
        /_1408\.webp$/,
        `Oversized image ${key} (${img.width}w) must cap fallback src at _1408.webp`,
      );
    } else {
      assert.equal(
        img.src,
        key,
        `Image ${key} (${img.width}w <= ${MAX_WIDTH}) should keep original as fallback src`,
      );
    }

    const candidates = img.srcSet
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    assert.ok(
      candidates.length >= 1,
      `Expected at least one srcSet candidate for ${key}`,
    );

    let prevW = 0;
    for (const candidate of candidates) {
      const m = candidate.match(/^(\/images\/research\/\S+\.webp)\s+(\d+)w$/);
      assert.ok(m, `Invalid srcSet candidate "${candidate}" for ${key}`);
      const [, url, widthStr] = m;
      const w = Number(widthStr);
      assert.ok(
        w > prevW,
        `srcSet widths must be strictly ascending for ${key} (${w} <= ${prevW})`,
      );
      assert.ok(
        w <= MAX_WIDTH,
        `Variant width ${w}w exceeds max width ${MAX_WIDTH}w for ${key}`,
      );
      assert.ok(
        w <= img.width,
        `Variant width ${w}w exceeds source width ${img.width}w for ${key}`,
      );
      prevW = w;
      assert.ok(
        fs.existsSync(path.join(ROOT, "public", url)),
        `Missing variant on disk: ${url}`,
      );
    }

    const expectedMax = img.width > MAX_WIDTH ? MAX_WIDTH : img.width;
    assert.equal(
      prevW,
      expectedMax,
      `Largest srcSet candidate for ${key} should be ${expectedMax}w, got ${prevW}w`,
    );
  }
});

test("src/components/mdx.tsx looks up research manifest and forwards srcSet and sizes", () => {
  const mdxSrc = read("src/components/mdx.tsx");
  assert.ok(
    mdxSrc.includes("getResearchImage"),
    "src/components/mdx.tsx must import and call getResearchImage",
  );
  assert.match(
    mdxSrc,
    /\bsrcSet=\{/,
    "src/components/mdx.tsx must pass srcSet to GroundedImg",
  );
  assert.match(
    mdxSrc,
    /\bsizes=\{/,
    "src/components/mdx.tsx must pass sizes to GroundedImg",
  );
  assert.ok(
    mdxSrc.includes("(max-width: 752px) calc(100vw - 3rem), 704px"),
    "src/components/mdx.tsx must use the article-grid sizes attribute",
  );
});
