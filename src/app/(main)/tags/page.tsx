import type { Metadata } from "next";
import Link from "next/link";

import { PageShell } from "@/components/page-shell";
import { COLLECTIONS, type Collection } from "@/lib/content";
import { SITE_URL } from "@/lib/site";
import { getAllTags, tagHref } from "@/lib/tags";

const COLLECTION_NAME: Record<Collection, string> = {
  photography: "Portfolio",
  research: "Research",
  blog: "Blog",
};

const canonical = `${SITE_URL}/tags`;

export const metadata: Metadata = {
  title: "Tags",
  description: "全站标签索引，涵盖摄影、研究与文章。",
  alternates: { canonical },
  openGraph: { url: canonical },
};

/**
 * Static site-wide tag directory (`/tags`) — lists every active tag across
 * Portfolio, Research, and Blog with its entry count and collections.
 */
export default function TagsIndexPage() {
  const tags = getAllTags();

  return (
    <PageShell
      kicker="Tags / 标签索引"
      title="Tags"
      titleZh={`共 ${tags.length} 个标签`}
      measure="index"
    >
      {tags.length === 0 ? (
        <p className="py-16 text-muted">No tags yet.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tags.map((tag) => {
            const presentCollections = COLLECTIONS.filter((collection) =>
              tag.entries.some((entry) => entry.collection === collection),
            );
            const count = tag.entries.length;

            return (
              <li key={tag.slug}>
                <Link
                  href={tagHref(tag.slug)}
                  className="group relative flex h-full flex-col justify-between gap-3 border border-rule p-4 transition-colors duration-300 hover:border-ink/35 focus-visible:border-ink/35 sm:p-5"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-serif text-lg leading-snug text-ink transition-colors duration-300 group-hover:text-accent group-focus-visible:text-accent">
                      {tag.label}
                    </span>
                    <span className="shrink-0 font-mono text-xs tracking-label-tight tabular-nums text-muted">
                      {count}
                    </span>
                  </div>

                  <p className="font-mono text-xs tracking-label-tight uppercase text-muted">
                    {presentCollections
                      .map((collection) => COLLECTION_NAME[collection])
                      .join(" · ")}
                  </p>

                  <span className="absolute bottom-0 left-0 h-px w-0 bg-accent transition-all duration-500 ease-out group-hover:w-full group-focus-visible:w-full" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </PageShell>
  );
}
