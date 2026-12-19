import Link from "next/link";

import { type ShelfEntry, formatDate } from "@/lib/shelf";
import { COLLECTION_SITES } from "@/lib/routes";

/**
 * Joins optional metadata fields with a middot while removing empty values
 * and case-insensitive duplicates (e.g. when `status` and `venue` are both
 * set to "Field notes").
 */
export function formatEntryDetail(values: (string | undefined)[]): string {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const raw of values) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(trimmed);
  }

  return unique.join(" · ");
}

/**
 * Editorial bordered entry card shared across /blog, /research, and /tags/[tag].
 * Keeps the corner index number and bottom crimson accent wipe on hover.
 */
export function EntryCard({ entry, index }: { entry: ShelfEntry; index: number }) {
  const detail = formatEntryDetail([entry.status, entry.venue]);
  const href = `${COLLECTION_SITES[entry.collection].basePath}/${entry.slug}`;

  return (
    <Link
      href={href}
      className="group relative block border border-rule p-5 transition-all duration-500 hover:border-ink/35 focus-visible:border-ink/35 sm:p-6 lg:p-8"
    >
      <span className="label-caps absolute top-4 right-4 sm:top-5 sm:right-5 lg:top-7 lg:right-7">
        {String(index + 1).padStart(2, "0")}
      </span>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-10">
        {/* Even split: the narrower measure leaves a CJK title too little
            room to set on two lines at anything less. */}
        <div className="lg:w-1/2">
          <p className="kicker mb-3">{formatDate(entry.date)}</p>
          <h3 className="pr-10 font-serif text-xl leading-tight transition-colors duration-300 group-hover:text-accent group-focus-visible:text-accent sm:text-2xl">
            {entry.title}
          </h3>
          {detail ? <p className="label-caps mt-3">{detail}</p> : null}
        </div>

        {/* pr clears the index number sitting in the corner above. */}
        <div className="lg:w-1/2 lg:border-l lg:border-rule lg:pr-10 lg:pl-8">
          {entry.summary ? (
            <p className="leading-relaxed text-ink-soft">{entry.summary}</p>
          ) : null}

          <p className="label-caps mt-5 flex items-center gap-3 transition-colors duration-300 group-hover:text-ink group-focus-visible:text-ink">
            Read <span aria-hidden="true" className="cta-arrow">→</span>
          </p>
        </div>
      </div>

      {/* Red rule wipes across the foot on hover — the diary's tell. */}
      <span className="absolute bottom-0 left-0 h-px w-0 bg-accent transition-all duration-500 ease-out group-hover:w-full group-focus-visible:w-full" />
    </Link>
  );
}
