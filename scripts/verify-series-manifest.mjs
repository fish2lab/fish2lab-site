/**
 * Verifies invariants on src/lib/series-frames.generated.ts and public/images/series:
 * - Bounded `src` URLs (<= 1600w variant when width > 1600, raw original when width <= 1600)
 * - Intermediate `srcSet` steps ([800, 1200, 1600, 2000, 2560]) with no upscaling
 * - `originalSrc` emitted iff width > 2560
 * - Every referenced file exists on disk under public/
 */
import matter from "gray-matter";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const STEPS = [800, 1200, 1600, 2000, 2560];
const MAX_ORIGINAL = STEPS[STEPS.length - 1];
const FALLBACK_MAX = 1600;
const ASSETS_URL = (
  process.env.NEXT_PUBLIC_ASSETS_URL ||
  process.env.ASSETS_URL ||
  "https://assets.fish2lab.com"
).replace(/\/+$/, "");

import { SERIES_FRAMES } from "../src/lib/series-frames.generated.ts";

let totalFrames = 0;
let oversizedCount = 0;
let narrowCount = 0;

for (const [slug, frames] of Object.entries(SERIES_FRAMES)) {
  assert.ok(Array.isArray(frames) && frames.length > 0, `${slug} has no frames`);

  const { data } = matter.read(path.join("content/photography", slug + ".mdx"));
  for (const frame of frames) {
    assert.ok(data.frameAlts?.[frame.fileName]?.trim(), `Missing alt for ${slug}/${frame.fileName}`);
    totalFrames += 1;
    const label = `${slug} (${frame.src}, ${frame.width}x${frame.height})`;

    // 1. Referenced `src` must exist on disk.
    const srcDiskPath = path.join("public", frame.src);
    assert.ok(fs.existsSync(srcDiskPath), `${label}: missing src on disk`);

    // 2. Bounded `src` check.
    if (frame.width > FALLBACK_MAX) {
      assert.match(
        frame.src,
        /_1600\.webp$/,
        `${label}: expected _1600.webp bounded fallback src`,
      );
    } else {
      narrowCount += 1;
      assert.doesNotMatch(
        frame.src,
        new RegExp(`_(${STEPS.join("|")})\\.webp$`),
        `${label}: frames <= ${FALLBACK_MAX}px should keep original as src`,
      );
    }

    // 3. `originalSrc` check.
    if (frame.width > MAX_ORIGINAL) {
      oversizedCount += 1;
      const expectedOriginalSrc = `${ASSETS_URL}/images/series/${slug}/${frame.fileName}`;
      assert.equal(
        frame.originalSrc,
        expectedOriginalSrc,
        `${label}: expected originalSrc to point to R2 custom domain (${expectedOriginalSrc})`,
      );
      assert.doesNotMatch(
        frame.originalSrc,
        new RegExp(`_(${STEPS.join("|")})\\.webp$`),
        `${label}: originalSrc should point to full-resolution original`,
      );
      assert.ok(
        !fs.existsSync(path.join("public/images/series", slug, frame.fileName)),
        `${label}: offloaded original should not be bundled under public/images/series/`,
      );
    } else {
      assert.equal(
        frame.originalSrc,
        undefined,
        `${label}: frames <= ${MAX_ORIGINAL}px must omit originalSrc`,
      );
    }

    // 4. `srcSet` steps and no upscaling.
    const entries = frame.srcSet
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((entry) => {
        const [url, descriptor] = entry.split(/\s+/);
        assert.match(descriptor, /^\d+w$/, `${label}: invalid descriptor ${descriptor}`);
        return { url, w: Number(descriptor.slice(0, -1)) };
      });

    const expectedWidths = STEPS.filter((s) => s < frame.width);
    if (frame.width <= MAX_ORIGINAL) expectedWidths.push(frame.width);

    assert.deepEqual(
      entries.map((e) => e.w),
      expectedWidths,
      `${label}: unexpected srcSet widths`,
    );

    for (const { url, w } of entries) {
      assert.ok(w <= frame.width, `${label}: upscaled candidate ${w}w > ${frame.width}`);
      assert.ok(
        fs.existsSync(path.join("public", url)),
        `${label}: missing srcSet file ${url} on disk`,
      );
    }
  }
}

assert.ok(totalFrames > 0, "Expected at least one frame");
assert.ok(oversizedCount > 0, "Expected oversized frames with originalSrc");
assert.ok(narrowCount > 0, "Expected narrow frames <= 1600px");

console.log(
  `verified ${Object.keys(SERIES_FRAMES).length} series, ${totalFrames} frames (${oversizedCount} oversized with originalSrc, ${narrowCount} narrow <= ${FALLBACK_MAX}px)`,
);
