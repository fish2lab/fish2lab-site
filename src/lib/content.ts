import fs from "node:fs";
import path from "node:path";

import matter from "gray-matter";

import { spaceCjk } from "@/lib/cjk-spacing";
import { curlQuotes } from "@/lib/reading";
import {
  COLLECTIONS,
  type Collection,
  type Shelf,
  type ShelfEntry,
  type ShelfGroup,
  formatDate,
  groupByShelf,
} from "@/lib/shelf";

export {
  COLLECTIONS,
  type Collection,
  type Shelf,
  type ShelfEntry,
  type ShelfGroup,
  formatDate,
  groupByShelf,
};

/**
 * Content is read from disk at build time only. Every route that touches this
 * module sets `generateStaticParams` + `dynamicParams = false`, so the
 * Cloudflare Worker serves prerendered HTML and never calls `fs`.
 */

const CONTENT_ROOT = path.join(process.cwd(), "content");

export type Entry = {
  collection: Collection;
  slug: string;
  title: string;
  /** Chinese title, shown alongside the Latin one on series pages. */
  titleZh?: string;
  /** Bilingual standfirst, e.g. "Pure sensation / 纯粹感官". */
  subtitle?: string;
  /** ISO `YYYY-MM-DD`, used for sorting. */
  date: string;
  /** Optional ISO `YYYY-MM-DD` when the entry was meaningfully revised. */
  updated?: string;
  /** Display year — may be a range like `2025–` for ongoing work. */
  year?: string;
  summary: string;
  body: string;
  draft: boolean;
  /**
   * Still worth linking to, but no longer how I'd write it or what I'd
   * recommend first. Shelves the entry under the legacy mark on the index.
   */
  legacy: boolean;
  /** Photography: cover image path under /public. */
  cover?: string;
  /** Photography: per-frame alt text keyed by frame filename or stem. */
  frameAlts?: Record<string, string>;
  /** Photography: where it was shot. */
  location?: string;
  /** Research: current state of the project. */
  status?: string;
  /** Research: venue, collaborators, or link-out label. */
  venue?: string;
  tags: string[];
};

export type AdjacentEntry = {
  collection: Collection;
  slug: string;
  title: string;
  date: string;
};

export type AdjacentEntries = {
  previous?: AdjacentEntry;
  next?: AdjacentEntry;
};

/**
 * YAML parses an unquoted `2026-04-09` into a `Date`, so frontmatter dates
 * arrive as either a string or a Date depending on whether the author quoted
 * them. Both are normalised to a plain `YYYY-MM-DD` string.
 */
function normaliseDate(
  value: unknown,
  source: string,
  field = "date",
): string {
  const iso =
    value instanceof Date
      ? value.toISOString().slice(0, 10)
      : String(value).slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    throw new Error(
      `${source} has an unparseable "${field}" (${String(value)}); expected YYYY-MM-DD`,
    );
  }

  return iso;
}

function parseFrameAlts(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  const entries: [string, string][] = [];
  for (const [key, rawAlt] of Object.entries(value)) {
    if (typeof rawAlt !== "string") continue;
    const alt = spaceCjk(rawAlt.trim());
    if (alt) entries.push([String(key), alt]);
  }

  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function readCollection(collection: Collection): Entry[] {
  const dir = path.join(CONTENT_ROOT, collection);
  if (!fs.existsSync(dir)) return [];

  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => {
      const raw = fs.readFileSync(path.join(dir, file), "utf8");
      const { data, content } = matter(raw);
      const slug = file.replace(/\.mdx$/, "");

      if (!data.title || !data.date) {
        throw new Error(
          `content/${collection}/${file} is missing a required "title" or "date" field`,
        );
      }

      // Frontmatter strings get the same 盘古之白 as the body — titles and
      // summaries are printed on cards and in metadata, not just here.
      return {
        collection,
        slug,
        title: spaceCjk(String(data.title)),
        titleZh: data.titleZh ? spaceCjk(String(data.titleZh)) : undefined,
        subtitle: data.subtitle ? spaceCjk(String(data.subtitle)) : undefined,
        date: normaliseDate(data.date, `content/${collection}/${file}`),
        updated: data.updated
          ? normaliseDate(data.updated, `content/${collection}/${file}`, "updated")
          : undefined,
        year: data.year ? String(data.year) : undefined,
        summary: curlQuotes(spaceCjk(String(data.summary ?? ""))),
        body: content,
        draft: Boolean(data.draft ?? false),
        legacy: Boolean(data.legacy ?? false),
        cover: data.cover ? String(data.cover) : undefined,
        frameAlts: parseFrameAlts(data.frameAlts),
        location: data.location ? spaceCjk(String(data.location)) : undefined,
        status: data.status ? spaceCjk(String(data.status)) : undefined,
        venue: data.venue ? spaceCjk(String(data.venue)) : undefined,
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      } satisfies Entry;
    });
}

const entriesCache = new Map<Collection, readonly Entry[]>();
const entryBySlugCache = new Map<Collection, ReadonlyMap<string, Entry>>();

function loadCollection(collection: Collection): readonly Entry[] {
  const isDev = process.env.NODE_ENV === "development";
  if (!isDev) {
    const cached = entriesCache.get(collection);
    if (cached) return cached;
  }

  const entries = readCollection(collection)
    .filter((entry) => isDev || !entry.draft)
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

  if (!isDev) {
    entriesCache.set(collection, entries);
    entryBySlugCache.set(
      collection,
      new Map(entries.map((entry) => [entry.slug, entry])),
    );
  }

  return entries;
}

/** Newest first. Drafts are dropped outside of `next dev`. */
export function getEntries(collection: Collection): Entry[] {
  const entries = loadCollection(collection);
  return process.env.NODE_ENV === "development"
    ? (entries as Entry[])
    : [...entries];
}

export function getEntry(
  collection: Collection,
  slug: string,
): Entry | undefined {
  if (process.env.NODE_ENV !== "development") {
    if (!entryBySlugCache.has(collection)) {
      loadCollection(collection);
    }
    return entryBySlugCache.get(collection)?.get(slug);
  }

  return loadCollection(collection).find((entry) => entry.slug === slug);
}

/** The single most recent entry, for the home page cards. */
export function getLatestEntry(collection: Collection): Entry | undefined {
  return loadCollection(collection)[0];
}

function toAdjacentEntry(entry: Entry | undefined): AdjacentEntry | undefined {
  if (!entry) return undefined;
  return {
    collection: entry.collection,
    slug: entry.slug,
    title: entry.title,
    date: entry.date,
  };
}

/**
 * Returns the chronological previous (older) and next (newer) non-draft
 * entries within the same collection for a given slug.
 */
export function getAdjacentEntries(
  collection: Collection,
  slug: string,
): AdjacentEntries {
  const entries = loadCollection(collection).filter((entry) => !entry.draft);
  const index = entries.findIndex((entry) => entry.slug === slug);
  if (index === -1) return {};

  return {
    previous: toAdjacentEntry(entries[index + 1]),
    next: toAdjacentEntry(entries[index - 1]),
  };
}

/** Groups entries by year for the timeline index pages. */
export function groupByYear(entries: Entry[]): [string, Entry[]][] {
  const buckets = new Map<string, Entry[]>();

  for (const entry of entries) {
    const year = entry.date.slice(0, 4);
    const bucket = buckets.get(year);
    if (bucket) bucket.push(entry);
    else buckets.set(year, [entry]);
  }

  return [...buckets.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}
