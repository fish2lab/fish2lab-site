import type { Metadata } from "next";

import { PageShell } from "@/components/page-shell";
import { TopicIndex, type TopicIndexEntry } from "@/components/topic-index";
import { indexMetadataFor } from "@/lib/collection-route";
import { getEntries } from "@/lib/content";
import { getCollectionTags, tagSlug } from "@/lib/tags";

export const metadata: Metadata = indexMetadataFor("research", {
  title: "Research",
  description: "研究进度与笔记，按时间倒序。",
});

export default function ResearchIndex() {
  const entries: TopicIndexEntry[] = getEntries("research").map((entry) => ({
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
  const tags = getCollectionTags("research");

  return (
    <PageShell
      kicker="Work in progress / 进行中"
      title="Research"
      titleZh="研究进度"
      measure="index"
      bodyClassName="reveal reveal-1 pb-14 lg:pb-20"
    >
      <TopicIndex
        collection="research"
        entries={entries}
        tags={tags}
        ariaLabel="Research topics"
      />
    </PageShell>
  );
}
