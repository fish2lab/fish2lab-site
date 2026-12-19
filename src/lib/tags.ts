import { spaceCjk } from "./cjk-spacing";
import { COLLECTIONS, type Collection, type Entry, getEntries } from "./content";
import { tagHref, tagSlug } from "./tag-utils";

export { tagHref, tagSlug };

/**
 * Tags — the site's one cross-collection index.
 *
 * Entries declare free-form tags in frontmatter, in whatever language and
 * casing fit the piece. This module is the single place that turns those
 * into something linkable: every tag is normalised (trimmed, case-folded)
 * so "LLM" and "llm" land on the same page, the first-seen spelling
 * supplies the display label, and the normalised form doubles as the URL
 * slug. If two tags ever need merging by hand, they are renamed in the
 * frontmatter — there is deliberately no synonym table to keep alive.
 *
 * Everything happens at build time: the index is read off disk like the
 * entries themselves, and /tags/[tag] prerenders one page per tag.
 */

export type TagInfo = {
  /** Normalised form — the dedupe key and the URL slug. */
  slug: string;
  /** First-seen spelling, used wherever the tag is printed. */
  label: string;
  /** Newest first, across all collections. */
  entries: Entry[];
};

export type CollectionTag = {
  /** Normalised form — matches `tagSlug` and the `?tag=` query parameter. */
  slug: string;
  /** Display label with CJK spacing applied. */
  label: string;
  /** Matching entries within the current collection. */
  count: number;
  /** Matching entries across all collections on the site. */
  totalCount: number;
  /** Cross-collection tag page URL (`/tags/[tag]`). */
  href: string;
};

let tagIndexCache: ReadonlyMap<string, TagInfo> | null = null;
let sortedTagsCache: readonly TagInfo[] | null = null;

function cloneTagInfo(info: TagInfo): TagInfo {
  return { ...info, entries: [...info.entries] };
}

function collectTags(): ReadonlyMap<string, TagInfo> {
  const isDev = process.env.NODE_ENV === "development";
  if (!isDev && tagIndexCache) return tagIndexCache;

  const bySlug = new Map<string, TagInfo>();

  for (const collection of COLLECTIONS) {
    for (const entry of getEntries(collection)) {
      const seenInEntry = new Set<string>();
      for (const raw of entry.tags) {
        const slug = tagSlug(raw);
        if (!slug || seenInEntry.has(slug)) continue;
        seenInEntry.add(slug);

        const info = bySlug.get(slug);
        if (info) info.entries.push(entry);
        // The label gets 盘古之白 ("AI工具" prints as "AI 工具"); the slug
        // keeps the raw spelling so existing tag URLs do not move.
        else bySlug.set(slug, { slug, label: spaceCjk(raw.trim()), entries: [entry] });
      }
    }
  }

  // Entries arrive collection by collection; re-sort so a tag's list reads
  // newest first no matter which sections the pieces live in.
  for (const info of bySlug.values()) {
    info.entries.sort((a, b) => b.date.localeCompare(a.date));
  }

  if (!isDev) {
    tagIndexCache = bySlug;
  }

  return bySlug;
}

function getSortedTags(): readonly TagInfo[] {
  const isDev = process.env.NODE_ENV === "development";
  if (!isDev && sortedTagsCache) return sortedTagsCache;

  const sorted = [...collectTags().values()].sort(
    (a, b) =>
      b.entries.length - a.entries.length || a.label.localeCompare(b.label),
  );

  if (!isDev) {
    sortedTagsCache = sorted;
  }

  return sorted;
}

/** Every tag, most-used first; ties break alphabetically by label. */
export function getAllTags(): TagInfo[] {
  const sorted = getSortedTags();
  return process.env.NODE_ENV === "development"
    ? (sorted as TagInfo[])
    : sorted.map(cloneTagInfo);
}

/** One tag by slug — the /tags/[tag] page's lookup. The param may arrive
 *  percent-encoded (build-time params are encoded; see the page's
 *  generateStaticParams) or already decoded (links built by tagHref are
 *  re-decoded by the router), so both forms are accepted. */
export function getTag(slug: string): TagInfo | undefined {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    // Not actually encoded — use as-is.
  }
  const info = collectTags().get(tagSlug(decoded));
  if (!info) return undefined;
  return process.env.NODE_ENV === "development" ? info : cloneTagInfo(info);
}

/**
 * The most-used tags touching at least one of the given collections — the
 * hero's flanking lists. A tag shared with another section still counts; it
 * is the section's entries that put it here.
 */
export function getTopTags(
  collections: readonly Collection[],
  limit: number,
): TagInfo[] {
  const top = getSortedTags()
    .filter((info) =>
      info.entries.some((entry) => collections.includes(entry.collection)),
    )
    .slice(0, limit);
  return process.env.NODE_ENV === "development" ? top : top.map(cloneTagInfo);
}

/**
 * Every tag used within a single collection, ordered by frequency within that
 * collection (breaking ties by site-wide frequency, then label). Carries the
 * cross-collection total count and `/tags/[tag]` href for the index strip.
 */
export function getCollectionTags(collection: Collection): CollectionTag[] {
  const scoped: CollectionTag[] = [];

  for (const info of getAllTags()) {
    const count = info.entries.filter(
      (entry) => entry.collection === collection,
    ).length;
    if (count === 0) continue;

    scoped.push({
      slug: info.slug,
      label: info.label,
      count,
      totalCount: info.entries.length,
      href: tagHref(info.slug),
    });
  }

  return scoped.sort(
    (a, b) =>
      b.count - a.count ||
      b.totalCount - a.totalCount ||
      a.label.localeCompare(b.label),
  );
}
