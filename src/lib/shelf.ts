export const COLLECTIONS = ["photography", "research", "blog"] as const;
export type Collection = (typeof COLLECTIONS)[number];

/**
 * Subset of `Entry` needed to render an index shelf row on either the server
 * or the client (without serializing full MDX bodies across the RSC boundary).
 */
export type ShelfEntry = {
  collection: Collection;
  slug: string;
  title: string;
  date: string;
  summary: string;
  legacy: boolean;
  status?: string;
  venue?: string;
};

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

export function formatDate(iso: string): string {
  return DATE_FORMAT.format(new Date(`${iso}T00:00:00Z`));
}

/**
 * The three shelves an index page sorts itself into: the newest piece, then
 * everything else still worth reading, then the archive.
 *
 * Each shelf is announced by a mark rather than a heading — see
 * `src/components/shelf-rows.tsx` — so the names here are never printed.
 */
export type Shelf = "latest" | "current" | "legacy";

export type ShelfGroup<T extends ShelfEntry = ShelfEntry> = {
  shelf: Shelf;
  entries: T[];
  /** Position of this shelf's first entry in the collection as a whole. */
  offset: number;
};

/**
 * Splits a newest-first list into its shelves, dropping any that came out
 * empty. A collection whose newest entry is marked legacy has no `latest`
 * shelf at all, which is the honest reading: nothing current has landed yet.
 */
export function groupByShelf<T extends ShelfEntry>(entries: T[]): ShelfGroup<T>[] {
  const live = entries.filter((entry) => !entry.legacy);
  const legacy = entries.filter((entry) => entry.legacy);

  const groups: { shelf: Shelf; entries: T[] }[] = [
    { shelf: "latest", entries: live.slice(0, 1) },
    { shelf: "current", entries: live.slice(1) },
    { shelf: "legacy", entries: legacy },
  ];

  let offset = 0;
  return groups
    .filter((group) => group.entries.length > 0)
    .map((group) => {
      const withOffset = { ...group, offset };
      offset += group.entries.length;
      return withOffset;
    });
}
