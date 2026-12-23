"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, Suspense, useMemo, useState } from "react";

import { En } from "@/components/bilingual";
import { EntryCard } from "@/components/entry-card";
import { ShelfRows } from "@/components/shelf-rows";
import type { Collection, ShelfEntry } from "@/lib/shelf";
import { tagSlug } from "@/lib/tag-utils";
import type { CollectionTag } from "@/lib/tags";

export type TopicIndexEntry = ShelfEntry & {
  /** Normalized tag slugs (`tagSlug`) for instant client-side filtering. */
  tagSlugs: string[];
};

const INITIAL_VISIBLE_TAGS = 6;
const MAX_EXPANDED_TAGS = 18;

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
    if (!hasFiltered) return null;
    const count = filteredEntries.length;
    const entryNoun = count === 1 ? "entry" : "entries";
    if (activeSlug && count === 0) {
      const displayTag = rawTag?.trim() || activeSlug;
      return (
        <>
          <En>No entries tagged</En> “{displayTag}”.
        </>
      );
    }
    if (activeSlug) {
      const label = activeTag?.label ?? rawTag?.trim() ?? activeSlug;
      return (
        <>
          <En>
            Showing {count} {entryNoun} tagged
          </En>{" "}
          “{label}”.
        </>
      );
    }
    return (
      <En>
        Showing all {count} {entryNoun}.
      </En>
    );
  }, [activeSlug, activeTag, filteredEntries.length, hasFiltered, rawTag]);

  const hasMore = tags.length > INITIAL_VISIBLE_TAGS;
  const visibleLimit = expanded ? MAX_EXPANDED_TAGS : INITIAL_VISIBLE_TAGS;
  const visibleTags = useMemo(() => {
    if (tags.length <= visibleLimit) return tags;
    const head = tags.slice(0, visibleLimit);
    if (activeTag && !head.some((t) => t.slug === activeTag.slug)) {
      return [...head.slice(0, visibleLimit - 1), activeTag];
    }
    return head;
  }, [activeTag, tags, visibleLimit]);

  const showCrossCollection = Boolean(
    activeTag && activeTag.totalCount > activeTag.count,
  );
  const activeLabel = activeTag?.label ?? rawTag?.trim() ?? activeSlug;
  const entryWord = (count: number) => (count === 1 ? "entry" : "entries");

  return (
    <div>
      {tags.length > 0 ? (
        <nav
          aria-label={ariaLabel}
          className="flex flex-col gap-y-2.5 border-b border-rule py-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-x-6"
        >
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0 font-mono text-xs tracking-label-tight uppercase">
            <button
              type="button"
              onClick={() => onSelectTag(null)}
              aria-pressed={!activeSlug}
              className={`${ITEM_BASE} ${!activeSlug ? ITEM_ACTIVE : ITEM_IDLE}`}
            >
              <En
                className={`${LABEL_BASE} ${!activeSlug ? LABEL_ACTIVE : LABEL_IDLE}`}
              >
                All
              </En>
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
                      {tag.label} ({tag.count})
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
                  <En>{expanded ? "Less −" : "More +"}</En>
                </button>
              </>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-xs tracking-label-tight uppercase">
            {showCrossCollection && activeTag ? (
              <Link
                href={activeTag.href}
                className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 text-ink-soft transition-colors duration-200 hover:text-ink focus-visible:text-ink"
              >
                <En>Cross-collection · {activeTag.totalCount}</En>
                <span className="cta-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            ) : null}

            <Link
              href="/tags"
              className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 text-muted transition-colors duration-200 hover:text-ink focus-visible:text-ink"
            >
              <En>All tags</En>
              <span className="cta-arrow" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
        </nav>
      ) : null}

      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {statusMessage}
      </p>

      {activeSlug ? (
        filteredEntries.length === 0 ? (
          <div className="pt-10 lg:pt-12">
            <div className="border border-rule p-6 sm:p-8">
              <p className="font-serif text-lg text-ink">
                <En>No entries tagged</En> “{activeLabel}”.
              </p>
              <button
                type="button"
                onClick={() => onSelectTag(null)}
                className="mt-4 cursor-pointer border-b border-accent pb-0.5 font-mono text-xs tracking-label-tight uppercase text-accent transition-opacity duration-200 hover:opacity-75"
              >
                <En>Show all entries</En>
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
              <p className="font-mono text-xs tracking-label-tight uppercase text-muted">
                <En>
                  Showing {filteredEntries.length}{" "}
                  {entryWord(filteredEntries.length)} for
                </En>{" "}
                {activeLabel}
              </p>
              <button
                type="button"
                onClick={() => onSelectTag(null)}
                className="cursor-pointer border-b border-accent pb-0.5 font-mono text-xs tracking-label-tight uppercase text-accent transition-opacity duration-200 hover:opacity-75"
              >
                <En>Clear filter</En>
              </button>
            </div>

            <div className="flex flex-col gap-5">
              {filteredEntries.map((entry, index) => (
                <EntryCard key={entry.slug} entry={entry} index={index} />
              ))}
            </div>
          </div>
        )
      ) : (
        <div className="pt-10 lg:pt-12">
          <ShelfRows entries={entries} collection={collection} />
        </div>
      )}
    </div>
  );
}
