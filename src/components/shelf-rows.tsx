import { EntryCard } from "@/components/entry-card";
import {
  type Collection,
  type ShelfEntry,
  type Shelf,
  groupByShelf,
} from "@/lib/shelf";

/**
 * Shelf marks. The image carries the character of each shelf; the bilingual
 * label beneath it makes the status explicit.
 */
const MARKS: Record<
  Shelf,
  Partial<Record<Collection, string>> & {
    default: string;
    labelZh: string;
    labelEn: string;
  }
> = {
  latest: {
    default: "shelf-latest",
    labelZh: "新鲜现捕",
    labelEn: "Newest",
  },
  current: {
    blog: "shelf-current-blog",
    research: "shelf-current-research",
    default: "shelf-current-blog",
    labelZh: "常看常新",
    labelEn: "Normal",
  },
  legacy: {
    default: "shelf-legacy",
    labelZh: "朝花夕拾",
    labelEn: "Legacy",
  },
};

/**
 * Research and blog index — entries in shelves, each announced by a mark.
 *
 * Below `sm` (640px), the mark sits in a compact horizontal header strip above
 * full-width cards so narrow screens do not lose a left gutter. From `sm` up,
 * the mark moves into a sticky left-margin rail that rides down for as long as
 * its own shelf is on screen, parks under the NeoBar, and is pushed out by the
 * next shelf's mark.
 */
export function ShelfRows({
  entries,
  collection,
}: {
  entries: ShelfEntry[];
  collection: Collection;
}) {
  if (entries.length === 0) {
    return <p className="py-16 text-muted">Nothing published yet.</p>;
  }

  return (
    <div className="flex flex-col gap-12 lg:gap-16">
      {groupByShelf(entries).map(({ shelf, entries: shelfEntries, offset }) => {
        const mark = MARKS[shelf];
        const file = mark[collection] ?? mark.default;

        return (
          <section
            key={shelf}
            className="grid grid-cols-1 gap-y-3 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-x-7 sm:gap-y-0"
          >
            {/* Horizontal header strip on mobile; full-height sticky track from sm up. */}
            <div>
              <div className="flex items-center gap-2.5 sm:sticky sm:top-[calc(var(--neobar-space)+1rem)] sm:flex-col sm:items-center sm:gap-2">
                <img
                  src={`/images/mark/${file}_112.webp`}
                  srcSet={`/images/mark/${file}_112.webp 112w, /images/mark/${file}_224.webp 224w`}
                  sizes="(min-width: 640px) 3.5rem, 1.75rem"
                  width={534}
                  height={534}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  className="size-7 shrink-0 sm:size-14"
                />
                <h2 className="label-caps flex items-center gap-1.5 leading-relaxed sm:flex-col sm:gap-0">
                  <span>{mark.labelZh}</span>
                  <span>· {mark.labelEn}</span>
                </h2>
              </div>
            </div>

            <div className="flex flex-col gap-5">
              {shelfEntries.map((entry, index) => (
                <EntryCard
                  key={entry.slug}
                  entry={entry}
                  index={offset + index}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
