import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import { EntryCard } from "@/components/entry-card";
import { PageShell } from "@/components/page-shell";
import { type Collection } from "@/lib/content";
import { SITE_URL } from "@/lib/site";
import { getAllTags, getTag } from "@/lib/tags";

const getCachedTag = cache(getTag);

// NOTE: no `dynamicParams = false` here. This Next version cannot serve
// prerendered dynamic paths that need percent-encoding (Chinese tags,
// spaces): the request matcher never hits the baked route, so an allowlist
// turns every one of them into a 404. Leaving dynamicParams open lets those
// paths render on demand (cached afterwards); ASCII tags still serve their
// prerendered copies as before.
export function generateStaticParams() {
  return getAllTags().map(({ slug }) => ({ tag: slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { tag } = await params;
  const info = getCachedTag(tag);
  if (!info) return {};

  // Tag pages live on the apex host only — they cut across collections, so
  // no subdomain could own them.
  const canonical = `${SITE_URL}/tags/${encodeURIComponent(info.slug)}`;

  return {
    title: info.label,
    description: `与「${info.label}」相关的 ${info.entries.length} 篇内容。`,
    alternates: { canonical },
    openGraph: { url: canonical },
  };
}

const COLLECTION_LABEL: Record<Collection, string> = {
  photography: "Portfolio / 摄影系列",
  research: "Research / 研究",
  blog: "Blog / 文章",
};

/**
 * One tag, everything it touches — grouped by section so a tag that spans
 * photography and writing still reads as one topic rather than a pile of
 * links. Rows are plain: title, date, a line of summary, nothing else
 * competing with the tag itself.
 */
export default async function TagPage({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  const info = getCachedTag(tag);
  if (!info) notFound();

  const groups = (Object.keys(COLLECTION_LABEL) as Collection[])
    .map((collection) => ({
      collection,
      entries: info.entries.filter((entry) => entry.collection === collection),
    }))
    .filter((group) => group.entries.length > 0);

  return (
    <PageShell
      kicker="Tag / 标签"
      title={info.label}
      titleZh={`${info.entries.length} 篇相关内容`}
      measure="index"
      bodyClassName="reveal reveal-1 pb-14 lg:pb-20"
    >
      <nav
        aria-label="Tag navigation"
        className="flex items-center justify-between border-b border-rule py-1.5"
      >
        <Link
          href="/tags"
          className="group inline-flex min-h-11 items-center gap-1.5 font-mono text-xs tracking-label-tight uppercase text-muted transition-colors duration-200 hover:text-ink focus-visible:text-ink"
        >
          <span
            aria-hidden="true"
            className="cta-arrow inline-block rotate-180"
          >
            →
          </span>
          <span>All tags</span>
        </Link>
      </nav>

      <div className="flex flex-col gap-14 pt-10 lg:pt-12">
        {groups.map(({ collection, entries }) => (
          <section key={collection}>
            <h2 className="label-caps mb-5 leading-[1.7]">{COLLECTION_LABEL[collection]}</h2>
            <div className="flex flex-col gap-5">
              {entries.map((entry, index) => (
                <EntryCard key={entry.slug} entry={entry} index={index} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </PageShell>
  );
}
