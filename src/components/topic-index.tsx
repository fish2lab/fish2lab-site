"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, Suspense, useMemo, useState } from "react";

import { ShelfRows } from "@/components/shelf-rows";
import type { Collection, ShelfEntry } from "@/lib/shelf";
import { tagSlug } from "@/lib/tag-utils";
import type { CollectionTag } from "@/lib/tags";

export type TopicIndexEntry = ShelfEntry & {
  /** Normalized tag slugs (`tagSlug`) for instant client-side filtering. */
  tagSlugs: string[];
};

const INITIAL_VISIBLE_TAGS = 6;

const ITEM_BASE =
  "cursor-pointer min-h-6 border-b pb-0.5 uppercase transition-colors duration-200";
const ITEM_ACTIVE = "border-accent text-accent";
const ITEM_IDLE = "border-transparent text-muted hover:text-ink";

/**
 * Quiet editorial topic strip + shelved entry list for `/research` and `/blog`.
 *
 * Reads and writes `?tag=<slug>` via `useSearchParams` and `history.pushState`
 * so filtered views are shareable, work with browser back/forward navigation,
 * and update in place without a full page transition. Wrapped in `<Suspense>`
 * so static prerendering emits the full unfiltered index with zero shift.
 */
export function TopicIndex({
  collection,
  entries,
  tags,
  ariaLabel,
}: {
  collection: Collection;
  entries: TopicIndexEntry[];
  tags: CollectionTag[];
  ariaLabel: string;
}) {
  return (
    <Suspense
      fallback={
        <TopicIndexView
          collection={collection}
          entries={entries}
          tags={tags}
          ariaLabel={ariaLabel}
          rawTag={null}
          onSelectTag={() => {}}
        />
      }
    >
      <TopicIndexInteractive
        collection={collection}
        entries={entries}
        tags={tags}
        ariaLabel={ariaLabel}
      />
    </Suspense>
  );
}

function TopicIndexInteractive({
  collection,
  entries,
  tags,
  ariaLabel,
}: {
  collection: Collection;
  entries: TopicIndexEntry[];
  tags: CollectionTag[];
  ariaLabel: string;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawTag = searchParams.get("tag");

  const handleSelectTag = (nextSlug: string | null) => {
    const currentQuery = searchParams.toString();
    const currentUrl = currentQuery ? `${pathname}?${currentQuery}` : pathname;
    const params = new URLSearchParams(currentQuery);
    if (nextSlug) {
      params.set("tag", nextSlug);
    } else {
      params.delete("tag");
    }
    const query = params.toString();
    const nextUrl = query ? `${pathname}?${query}` : pathname;
    if (nextUrl === currentUrl) return;
    window.history.pushState(null, "", nextUrl);
  };

  return (
    <TopicIndexView
      collection={collection}
      entries={entries}
      tags={tags}
      ariaLabel={ariaLabel}
      rawTag={rawTag}
      onSelectTag={handleSelectTag}
    />
  );
}

function TopicIndexView({
  collection,
  entries,
  tags,
  ariaLabel,
  rawTag,
  onSelectTag,
}: {
  collection: Collection;
  entries: TopicIndexEntry[];
  tags: CollectionTag[];
  ariaLabel: string;
  rawTag: string | null;
  onSelectTag: (nextSlug: string | null) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const activeSlug = rawTag ? tagSlug(rawTag) : "";
  const activeTag = useMemo(
    () => (activeSlug ? tags.find((t) => t.slug === activeSlug) : undefined),
    [activeSlug, tags],
  );

  const filteredEntries = useMemo(() => {
    if (!activeSlug) return entries;
    return entries.filter((entry) => entry.tagSlugs.includes(activeSlug));
  }, [activeSlug, entries]);

  const [prevActiveSlug, setPrevActiveSlug] = useState(activeSlug);
  const [hasFiltered, setHasFiltered] = useState(false);

  if (activeSlug !== prevActiveSlug) {
    setPrevActiveSlug(activeSlug);
    setHasFiltered(true);
  }

  const statusMessage = useMemo(() => {
    if (!hasFiltered) return "";
    const count = filteredEntries.length;
    const entryNoun = count === 1 ? "entry" : "entries";
    if (activeSlug && count === 0) {
      const displayTag = rawTag?.trim() || activeSlug;
      return `No entries tagged “${displayTag}”.`;
    }
    if (activeSlug) {
      const label = activeTag?.label ?? rawTag?.trim() ?? activeSlug;
      return `Showing ${count} ${entryNoun} tagged “${label}”.`;
    }
    return `Showing all ${count} ${entryNoun}.`;
  }, [activeSlug, activeTag, filteredEntries.length, hasFiltered, rawTag]);

  const hasMore = tags.length > INITIAL_VISIBLE_TAGS;
  const visibleTags = useMemo(() => {
    if (expanded || !hasMore) return tags;
    const head = tags.slice(0, INITIAL_VISIBLE_TAGS);
    if (activeTag && !head.some((t) => t.slug === activeTag.slug)) {
      return [...head.slice(0, INITIAL_VISIBLE_TAGS - 1), activeTag];
    }
    return head;
  }, [activeTag, expanded, hasMore, tags]);

  return (
    <div>
      {tags.length > 0 ? (
        <nav
          aria-label={ariaLabel}
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-rule py-3.5"
        >
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-mono text-xs tracking-label-tight uppercase">
            <button
              type="button"
              onClick={() => onSelectTag(null)}
              aria-pressed={!activeSlug}
              className={`${ITEM_BASE} ${!activeSlug ? ITEM_ACTIVE : ITEM_IDLE}`}
            >
              All
            </button>

            {visibleTags.map((tag) => {
              const isActive = tag.slug === activeSlug;
              return (
                <Fragment key={tag.slug}>
                  <span aria-hidden="true" className="select-none text-muted/50">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectTag(isActive ? null : tag.slug)}
                    aria-pressed={isActive}
                    className={`${ITEM_BASE} ${isActive ? ITEM_ACTIVE : ITEM_IDLE}`}
                  >
                    {tag.label}
                  </button>
                </Fragment>
              );
            })}

            {hasMore ? (
              <>
                <span aria-hidden="true" className="select-none text-muted/50">
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => !prev)}
                  aria-expanded={expanded}
                  className="cursor-pointer min-h-6 pb-0.5 uppercase text-muted transition-colors duration-200 hover:text-ink"
                >
                  {expanded ? "Less −" : "More +"}
                </button>
              </>
            ) : null}
          </div>

          {activeTag ? (
            <Link
              href={activeTag.href}
              className="group inline-flex shrink-0 items-center gap-1.5 font-mono text-xs tracking-label-tight uppercase text-ink-soft transition-colors duration-200 hover:text-ink"
            >
              <span>Cross-collection · {activeTag.totalCount}</span>
              <span className="cta-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          ) : null}
        </nav>
      ) : null}

      <div className="pt-10 lg:pt-12">
        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {statusMessage}
        </p>
        {activeSlug && filteredEntries.length === 0 ? (
          <div className="border border-rule p-6 sm:p-8">
            <p className="font-serif text-lg text-ink">
              No entries tagged “{rawTag?.trim()}”.
            </p>
            <button
              type="button"
              onClick={() => onSelectTag(null)}
              className="mt-4 cursor-pointer border-b border-accent pb-0.5 font-mono text-xs tracking-label-tight uppercase text-accent transition-opacity duration-200 hover:opacity-75"
            >
              Show all entries
            </button>
          </div>
        ) : (
          <ShelfRows entries={filteredEntries} collection={collection} />
        )}
      </div>
    </div>
  );
}
