import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const SRC_ROOT = path.join(REPO_ROOT, "src");

// Resolve Next.js `@/*` aliases and extensionless `.ts` imports under Node's
// native TypeScript test runner without modifying production import paths.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const resolved = path.join(SRC_ROOT, `${specifier.slice(2)}.ts`);
      return {
        url: pathToFileURL(resolved).href,
        shortCircuit: true,
      };
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith("file://")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const candidate = path.resolve(parentDir, `${specifier}.ts`);
      if (fs.existsSync(candidate)) {
        return {
          url: pathToFileURL(candidate).href,
          shortCircuit: true,
        };
      }
    }

    return nextResolve(specifier, context);
  },
});

const content = await import("./content.ts");
const tags = await import("./tags.ts");

function withNodeEnv(envValue, fn) {
  const previous = process.env.NODE_ENV;
  if (envValue === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = envValue;
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
}

test("production caches read all 27 MDX files once across repeated content and tag lookups", (t) => {
  const readSpy = t.mock.method(fs, "readFileSync");

  withNodeEnv("production", () => {
    // First full pass across all collections and tag APIs.
    const firstEntries = Object.fromEntries(
      content.COLLECTIONS.map((collection) => [
        collection,
        content.getEntries(collection),
      ]),
    );
    const totalEntries = Object.values(firstEntries).reduce(
      (sum, list) => sum + list.length,
      0,
    );
    assert.equal(totalEntries, 27);
    assert.equal(readSpy.mock.callCount(), 27);

    // Repeated collection, slug, and latest lookups must hit memory caches.
    for (const collection of content.COLLECTIONS) {
      const again = content.getEntries(collection);
      assert.deepEqual(again, firstEntries[collection]);

      const latest = content.getLatestEntry(collection);
      assert.deepEqual(latest, firstEntries[collection][0]);

      for (const entry of firstEntries[collection]) {
        assert.deepEqual(content.getEntry(collection, entry.slug), entry);
      }
      assert.equal(content.getEntry(collection, "non-existent-slug"), undefined);
    }

    // Tag index, sorted tag list, percent-encoded lookups, and top tags must
    // all serve from memory without additional disk reads.
    const allTags = tags.getAllTags();
    assert.ok(allTags.length > 0);
    assert.deepEqual(tags.getAllTags(), allTags);

    for (const info of allTags) {
      assert.deepEqual(tags.getTag(info.slug), info);
      assert.deepEqual(tags.getTag(encodeURIComponent(info.slug)), info);
    }
    assert.equal(tags.getTag("non-existent-tag"), undefined);

    const topResearch = tags.getTopTags(["research"], 5);
    assert.ok(topResearch.length <= 5);
    assert.deepEqual(tags.getTopTags(["research"], 5), topResearch);

    const topCreative = tags.getTopTags(["photography", "blog"], 7);
    assert.ok(topCreative.length <= 7);
    assert.deepEqual(tags.getTopTags(["photography", "blog"], 7), topCreative);

    assert.equal(readSpy.mock.callCount(), 27);
  });
});

test("development mode bypasses caches and produces identical outputs for published content", (t) => {
  const prodSnapshot = withNodeEnv("production", () => ({
    entries: Object.fromEntries(
      content.COLLECTIONS.map((collection) => [
        collection,
        content.getEntries(collection),
      ]),
    ),
    allTags: tags.getAllTags(),
    topResearch: tags.getTopTags(["research"], 5),
    topCreative: tags.getTopTags(["photography", "blog"], 7),
  }));

  const readSpy = t.mock.method(fs, "readFileSync");

  withNodeEnv("development", () => {
    const devEntries = Object.fromEntries(
      content.COLLECTIONS.map((collection) => [
        collection,
        content.getEntries(collection),
      ]),
    );
    assert.equal(readSpy.mock.callCount(), 27);

    // Calling getEntries again in development re-reads from disk.
    content.getEntries("blog");
    assert.equal(readSpy.mock.callCount(), 27 + devEntries.blog.length);

    // Calling getAllTags / getTag / getTopTags in development re-reads all 27 files each time.
    const beforeTags = readSpy.mock.callCount();
    const devAllTags = tags.getAllTags();
    assert.equal(readSpy.mock.callCount(), beforeTags + 27);

    const firstTag = devAllTags[0];
    assert.ok(firstTag);
    const devTag = tags.getTag(encodeURIComponent(firstTag.slug));
    assert.equal(readSpy.mock.callCount(), beforeTags + 54);
    assert.deepEqual(devTag, firstTag);

    const devTopResearch = tags.getTopTags(["research"], 5);
    const devTopCreative = tags.getTopTags(["photography", "blog"], 7);
    assert.equal(readSpy.mock.callCount(), beforeTags + 108);

    // When no drafts exist, outputs match production identically.
    const hasDrafts = Object.values(devEntries).some((list) =>
      list.some((entry) => entry.draft),
    );
    if (!hasDrafts) {
      assert.deepEqual(devEntries, prodSnapshot.entries);
      assert.deepEqual(devAllTags, prodSnapshot.allTags);
      assert.deepEqual(devTopResearch, prodSnapshot.topResearch);
      assert.deepEqual(devTopCreative, prodSnapshot.topCreative);
    }
  });
});

test("mutating returned arrays does not corrupt shared production caches", () => {
  withNodeEnv("production", () => {
    const blogBefore = content.getEntries("blog");
    const blogCount = blogBefore.length;
    blogBefore.pop();
    blogBefore.reverse();

    const blogAfter = content.getEntries("blog");
    assert.equal(blogAfter.length, blogCount);
    assert.equal(blogAfter[0].slug, content.getLatestEntry("blog")?.slug);

    const allTagsBefore = tags.getAllTags();
    const tagCount = allTagsBefore.length;
    const firstSlug = allTagsBefore[0].slug;
    const firstEntryCount = allTagsBefore[0].entries.length;
    allTagsBefore[0].entries.pop();
    allTagsBefore.pop();

    const allTagsAfter = tags.getAllTags();
    assert.equal(allTagsAfter.length, tagCount);
    assert.equal(allTagsAfter[0].slug, firstSlug);
    assert.equal(allTagsAfter[0].entries.length, firstEntryCount);

    const tagLookup = tags.getTag(firstSlug);
    assert.ok(tagLookup);
    tagLookup.entries.pop();
    assert.equal(tags.getTag(firstSlug)?.entries.length, firstEntryCount);

    const topBefore = tags.getTopTags(["photography", "blog"], 5);
    const topFirstEntries = topBefore[0].entries.length;
    topBefore[0].entries.pop();
    topBefore.pop();
    const topAfter = tags.getTopTags(["photography", "blog"], 5);
    assert.equal(topAfter.length, 5);
    assert.equal(topAfter[0].entries.length, topFirstEntries);
  });
});

test("thrown frontmatter validation errors are not cached", async (t) => {
  const freshContent = await import("./content.ts?error-test=1");
  const realReadFileSync = fs.readFileSync.bind(fs);
  let shouldCorrupt = true;

  t.mock.method(fs, "readFileSync", (filePath, options) => {
    if (shouldCorrupt && String(filePath).includes(`${path.sep}research${path.sep}`)) {
      return "---\ntitle: Broken Entry\ndate: not-a-date\n---\nBody\n";
    }
    return realReadFileSync(filePath, options);
  });

  withNodeEnv("production", () => {
    assert.throws(
      () => freshContent.getEntries("research"),
      /unparseable "date"/,
    );

    shouldCorrupt = false;
    const recovered = freshContent.getEntries("research");
    assert.equal(recovered.length, 3);
    assert.ok(freshContent.getEntry("research", recovered[0].slug));
  });
});

test("getAdjacentEntries returns chronological previous/next non-draft neighbors", () => {
  withNodeEnv("production", () => {
    const research = content.getEntries("research");
    assert.equal(research.length, 3);

    // Newest entry has previous (older) only, no next.
    const newest = research[0];
    const newestAdj = content.getAdjacentEntries("research", newest.slug);
    assert.equal(newestAdj.next, undefined);
    assert.deepEqual(newestAdj.previous, {
      collection: "research",
      slug: research[1].slug,
      title: research[1].title,
      date: research[1].date,
    });

    // Middle entry has both previous (older) and next (newer).
    const middle = research[1];
    const middleAdj = content.getAdjacentEntries("research", middle.slug);
    assert.deepEqual(middleAdj.previous, {
      collection: "research",
      slug: research[2].slug,
      title: research[2].title,
      date: research[2].date,
    });
    assert.deepEqual(middleAdj.next, {
      collection: "research",
      slug: research[0].slug,
      title: research[0].title,
      date: research[0].date,
    });

    // Oldest entry has next (newer) only, no previous.
    const oldest = research[2];
    const oldestAdj = content.getAdjacentEntries("research", oldest.slug);
    assert.equal(oldestAdj.previous, undefined);
    assert.deepEqual(oldestAdj.next, {
      collection: "research",
      slug: research[1].slug,
      title: research[1].title,
      date: research[1].date,
    });

    // Unknown slug returns empty object.
    assert.deepEqual(
      content.getAdjacentEntries("research", "does-not-exist"),
      {},
    );
  });
});

test("getAdjacentEntries skips draft entries even in development mode", async (t) => {
  const freshContent = await import("./content.ts?draft-adjacent-test=1");
  const realReadFileSync = fs.readFileSync.bind(fs);

  t.mock.method(fs, "readFileSync", (filePath, options) => {
    const raw = realReadFileSync(filePath, options);
    if (String(filePath).endsWith(`${path.sep}max-tokens-4096.mdx`)) {
      return String(raw).replace("status: Root-caused", "draft: true\nstatus: Root-caused");
    }
    return raw;
  });

  withNodeEnv("development", () => {
    const adj = freshContent.getAdjacentEntries("research", "llm-user-guide");
    assert.equal(adj.previous, undefined);
    assert.equal(adj.next?.slug, "content-is-a-repo");

    const draftAdj = freshContent.getAdjacentEntries("research", "max-tokens-4096");
    assert.deepEqual(draftAdj, {});
  });
});

test("readCollection parses optional updated date and rejects malformed updated values", async (t) => {
  const freshContent = await import("./content.ts?updated-date-test=1");
  const realReadFileSync = fs.readFileSync.bind(fs);
  let mode = "valid";

  t.mock.method(fs, "readFileSync", (filePath, options) => {
    const raw = realReadFileSync(filePath, options);
    if (String(filePath).endsWith(`${path.sep}llm-user-guide.mdx`)) {
      if (mode === "valid") {
        return String(raw).replace(
          "date: 2025-03-29",
          "date: 2025-03-29\nupdated: 2026-11-01",
        );
      }
      if (mode === "invalid") {
        return String(raw).replace(
          "date: 2025-03-29",
          "date: 2025-03-29\nupdated: not-a-date",
        );
      }
    }
    return raw;
  });

  withNodeEnv("development", () => {
    const entry = freshContent.getEntry("research", "llm-user-guide");
    assert.equal(entry?.updated, "2026-11-01");

    const untouched = freshContent.getEntry("research", "content-is-a-repo");
    assert.equal(untouched?.updated, undefined);

    mode = "invalid";
    assert.throws(
      () => freshContent.getEntries("research"),
      /unparseable "updated"/,
    );
  });
});
