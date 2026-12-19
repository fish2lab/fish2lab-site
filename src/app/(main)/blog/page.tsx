import type { Metadata } from "next";

import { PageShell } from "@/components/page-shell";
import { TopicIndex, type TopicIndexEntry } from "@/components/topic-index";
import { indexMetadataFor } from "@/lib/collection-route";
import { getEntries } from "@/lib/content";
import { getCollectionTags, tagSlug } from "@/lib/tags";

export const metadata: Metadata = indexMetadataFor("blog", {
  title: "Blog",
  description: "文章与随笔，按时间倒序。",
});

export default function BlogIndex() {
  const entries: TopicIndexEntry[] = getEntries("blog").map((entry) => ({
    collection: entry.collection,
    slug: entry.slug,
    title: entry.title,
    date: entry.date,
    summary: entry.summary,
    legacy: entry.legacy,
    status: entry.status,
    venue: entry.venue,
    tagSlugs: entry.tags.map(tagSlug),
  }));
  const tags = getCollectionTags("blog");

  return (
    <PageShell
      kicker="Notes & essays / 随笔"
      title="Blog"
      titleZh="文章"
      measure="index"
      bodyClassName="reveal reveal-1 pb-14 lg:pb-20"
    >
      <TopicIndex
        collection="blog"
        entries={entries}
        tags={tags}
        ariaLabel="Blog topics"
      />
    </PageShell>
  );
}
