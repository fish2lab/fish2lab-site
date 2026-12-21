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
  "inline-flex min-h-11 cursor-pointer items-center uppercase transition-colors duration-200";
const ITEM_ACTIVE = "text-accent";
const ITEM_IDLE = "text-muted hover:text-ink focus-visible:text-ink";
const LABEL_BASE = "border-b pb-0.5";
const LABEL_ACTIVE = "border-accent";
const LABEL_IDLE = "border-transparent";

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
    const params = new URLSearchParams(searchParams.toString());
    if (nextSlug) {
      params.set("tag", nextSlug);
    } else {
      params.delete("tag");
    }
    const query = params.toString();
    const nextUrl = query ? `${pathname}?${query}` : pathname;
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
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-0 border-b border-rule py-1.5"
        >
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0 font-mono text-xs tracking-label-tight uppercase">
            <button
              type="button"
              onClick={() => onSelectTag(null)}
              aria-pressed={!activeSlug}
              className={`${ITEM_BASE} ${!activeSlug ? ITEM_ACTIVE : ITEM_IDLE}`}
            >
              <span
                className={`${LABEL_BASE} ${!activeSlug ? LABEL_ACTIVE : LABEL_IDLE}`}
              >
                All
              </span>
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
                    <span
                      className={`${LABEL_BASE} ${isActive ? LABEL_ACTIVE : LABEL_IDLE}`}
                    >
                      {tag.label}
                    </span>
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
                  className="inline-flex min-h-11 cursor-pointer items-center uppercase text-muted transition-colors duration-200 hover:text-ink focus-visible:text-ink"
                >
                  {expanded ? "Less −" : "More +"}
                </button>
              </>
            ) : null}
          </div>

          {activeTag ? (
            <Link
              href={activeTag.href}
              className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 font-mono text-xs tracking-label-tight uppercase text-ink-soft transition-colors duration-200 hover:text-ink focus-visible:text-ink"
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
