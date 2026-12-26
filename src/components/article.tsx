import Link from "next/link";

import { Comments } from "@/components/comments";
import { GroundedImg } from "@/components/grounded-img";
import { Mdx } from "@/components/mdx";
import { type MetaItem, MetaList } from "@/components/meta-list";
import { ReadingRail } from "@/components/reading-rail";
import { spaceCjk } from "@/lib/cjk-spacing";
import { type AdjacentEntry, type Entry, formatDate } from "@/lib/content";
import { readingMinutes, tableOfContents } from "@/lib/reading";
import { COLLECTION_SITES, canonicalUrl } from "@/lib/routes";
import { SITE_AUTHOR, SITE_URL } from "@/lib/site";
import { tagHref } from "@/lib/tags";
import { SERIES_FRAMES } from "@/lib/series-frames.generated";

/** Widest preview step the gallery's srcset offers; see build-series-manifest. */
const PREVIEW_MAX = 2560;

const BACK = {
  photography: {
    href: "/portfolio",
    label: "All series / 全部系列",
    shortZh: "全部系列",
  },
  research: {
    href: "/research",
    label: "All research / 全部研究",
    shortZh: "全部研究",
  },
  blog: {
    href: "/blog",
    label: "All blog posts / 全部文章",
    shortZh: "全部文章",
  },
} as const;

const PAGER_BOUNDARIES = {
  photography: {
    earliest: "Earliest series / 已是首篇",
    latest: "Latest series / 已是最新",
  },
  research: {
    earliest: "Earliest note / 已是首篇",
    latest: "Latest note / 已是最新",
  },
  blog: {
    earliest: "Earliest post / 已是首篇",
    latest: "Latest post / 已是最新",
  },
} as const;

/**
 * One column, one width. Masthead, body text and frames all sit on the same
 * left and right edges, so nothing steps in or out down the page. Writing
 * (blog, research) adds a reading rail in the left margin from xl up — see
 * .article-grid in globals.css; photography keeps the bare column.
 */
export function Article({
  entry,
  previous,
  next,
}: {
  entry: Entry;
  previous?: AdjacentEntry;
  next?: AdjacentEntry;
}) {
  const frames = SERIES_FRAMES[entry.slug] ?? [];
  const back = BACK[entry.collection];
  const canonical = canonicalUrl(entry.collection, entry.slug);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": entry.collection === "blog" ? "BlogPosting" : "CreativeWork",
    mainEntityOfPage: canonical,
    name: entry.title,
    headline: entry.title,
    description: entry.summary,
    datePublished: entry.date,
    dateModified: entry.updated,
    author: {
      "@type": "Person",
      name: SITE_AUTHOR.name,
      url: `${SITE_URL}/about`,
    },
    image: entry.cover ? new URL(entry.cover, SITE_URL).href : undefined,
    keywords: entry.tags,
  };

  const isWriting = entry.collection !== "photography";
  const toc = isWriting ? tableOfContents(entry.body) : [];

  const status = entry.status?.trim() || undefined;
  const rawVenue = entry.venue?.trim() || undefined;
  const venue =
    rawVenue && status && rawVenue.toLowerCase() === status.toLowerCase()
      ? undefined
      : rawVenue;
  const showUpdated = Boolean(entry.updated && entry.updated !== entry.date);

  const meta: MetaItem[] = [
    {
      term: "Published / 发布",
      desc: entry.year ? (
        entry.year
      ) : (
        <time dateTime={entry.date}>{formatDate(entry.date)}</time>
      ),
    },
    ...(showUpdated && entry.updated
      ? [
          {
            term: "Updated / 更新",
            desc: (
              <time dateTime={entry.updated}>{formatDate(entry.updated)}</time>
            ),
          },
        ]
      : []),
    ...(isWriting
      ? [
          {
            term: "Reading / 阅读",
            desc: `${readingMinutes(entry.body)} 分钟`,
          },
        ]
      : []),
    ...(status ? [{ term: "Status / 状态", desc: status }] : []),
    ...(venue ? [{ term: "Venue / 发表", desc: venue }] : []),
    ...(entry.location
      ? [{ term: "Location / 地点", desc: entry.location }]
      : []),
    ...(frames.length
      ? [{ term: "Works / 作品", desc: `${frames.length} works` }]
      : []),
  ];

  const hasPager = Boolean(previous || next);
  const boundaries = PAGER_BOUNDARIES[entry.collection];

  return (
    <article className={isWriting ? "article-grid" : "flex flex-col"}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <header className="reveal flex flex-col gap-5 border-b border-rule pb-10">
        <Link
          href={back.href}
          className="print-hidden label-caps group flex items-center gap-2 self-start transition-colors hover:text-ink focus-visible:text-ink"
        >
          <span
            aria-hidden="true"
            className="cta-arrow inline-block rotate-180"
          >
            →
          </span>
          {back.label}
        </Link>

        <div className="flex flex-col gap-2">
          <h1
            id="article-title"
            tabIndex={-1}
            className="font-serif text-3xl leading-tight tracking-wide md:text-4xl"
          >
            {entry.title}
          </h1>
          {entry.titleZh ? (
            <p className="font-serif text-xl text-muted">{entry.titleZh}</p>
          ) : null}
        </div>

        {entry.subtitle ? <p className="kicker">{entry.subtitle}</p> : null}

        {isWriting && entry.summary ? (
          <p className="standfirst">{entry.summary}</p>
        ) : null}

        {entry.legacy ? (
          <div
            role="note"
            aria-label="Archived entry notice / 归档说明"
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border border-rule border-l-2 border-l-accent bg-surface/70 px-3.5 py-2.5 text-sm"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-mono text-xs tracking-(--tracking-label-tight) text-accent uppercase">
                朝花夕拾 · Legacy
              </span>
              <span className="text-ink-soft">此篇已归档，仅作记录参考</span>
            </div>
            <Link
              href={back.href}
              className="print-hidden group inline-flex shrink-0 items-center gap-1.5 text-sm text-muted transition-colors hover:text-accent focus-visible:text-accent"
            >
              <span>{back.shortZh}</span>
              <span aria-hidden="true" className="cta-arrow">
                →
              </span>
            </Link>
          </div>
        ) : null}

        <MetaList variant="grid" items={meta} />
      </header>

      {isWriting ? (
        <div className="article-rail-slot">
          <ReadingRail title={entry.title} toc={toc} />
        </div>
      ) : null}

      <div id="article-body" className="reveal reveal-1 py-12">
        <Mdx source={entry.body} />
      </div>

      {frames.length > 0 ? (
        <div className="reveal reveal-2 flex flex-col gap-8 sm:gap-12">
          {frames.map((frame, index) => (
            <figure key={frame.src} className="m-0 flex flex-col gap-2">
              {/* The first two frames load eagerly; GroundedImg is a client
                  component so that does not leak a preload into pages that
                  merely link here, and stops the shimmer once loaded. */}
              <GroundedImg
                frameClassName="framed"
                src={frame.src}
                srcSet={frame.srcSet}
                sizes="(min-width: 1024px) 47rem, (min-width: 832px) 49rem, calc(100vw - 3rem)"
                width={frame.width}
                height={frame.height}
                alt={entry.frameAlts?.[frame.fileName] ?? `${entry.title} — ${index + 1}`}
                loading={index < 2 ? "eager" : "lazy"}
                fetchPriority={index === 0 ? "high" : undefined}
                decoding="async"
              />
              {/* The gallery shows previews; frames kept at full size (the
                  GFX100s's 100 MP) link out to that WebP for pixel-peeping. */}
              {frame.width > PREVIEW_MAX ? (
                <figcaption className="label-caps self-end">
                  <a
                    href={frame.originalSrc ?? frame.src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors duration-300 hover:text-ink focus-visible:text-ink"
                  >
                    {Math.round((frame.width * frame.height) / 1e6)} MP 全尺寸{" "}
                    <span aria-hidden="true">↗</span>
                  </a>
                </figcaption>
              ) : null}
            </figure>
          ))}
        </div>
      ) : null}

      <div className="mt-14 flex flex-col gap-10">
        {entry.tags.length > 0 ? (
          <p className="label-caps flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-rule pt-6">
            {entry.tags.map((tag, index) => (
              <span key={tag} className="flex items-center gap-3">
                {index > 0 ? <span aria-hidden="true">·</span> : null}
                <Link
                  href={tagHref(tag)}
                  className="transition-colors duration-300 hover:text-ink focus-visible:text-ink"
                >
                  {spaceCjk(tag)}
                </Link>
              </span>
            ))}
          </p>
        ) : null}

        {hasPager ? (
          <nav
            aria-label="Article navigation / 篇目导航"
            className="print-hidden border-t border-rule pt-6"
          >
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="flex flex-col items-start gap-1.5 text-left">
                <span className="label-caps">Previous / 上一篇</span>
                {previous ? (
                  <Link
                    href={`${COLLECTION_SITES[previous.collection].basePath}/${previous.slug}`}
                    className="group flex flex-col items-start gap-1 text-left"
                  >
                    <span className="inline-flex items-baseline gap-2 font-serif text-base text-ink transition-colors group-hover:text-accent group-focus-visible:text-accent">
                      <span
                        aria-hidden="true"
                        className="inline-block text-muted transition-transform duration-300 group-hover:-translate-x-1 group-hover:text-accent group-focus-visible:-translate-x-1 group-focus-visible:text-accent"
                      >
                        ←
                      </span>
                      <span>{previous.title}</span>
                    </span>
                    <time
                      dateTime={previous.date}
                      className="font-mono text-xs text-muted"
                    >
                      {formatDate(previous.date)}
                    </time>
                  </Link>
                ) : (
                  <span className="text-sm text-muted italic">
                    {boundaries.earliest}
                  </span>
                )}
              </div>

              <div className="flex flex-col items-start gap-1.5 text-left sm:items-end sm:text-right">
                <span className="label-caps">Next / 下一篇</span>
                {next ? (
                  <Link
                    href={`${COLLECTION_SITES[next.collection].basePath}/${next.slug}`}
                    className="group flex flex-col items-start gap-1 text-left sm:items-end sm:text-right"
                  >
                    <span className="inline-flex items-baseline gap-2 font-serif text-base text-ink transition-colors group-hover:text-accent group-focus-visible:text-accent">
                      <span>{next.title}</span>
                      <span
                        aria-hidden="true"
                        className="cta-arrow text-muted group-hover:text-accent group-focus-visible:text-accent"
                      >
                        →
                      </span>
                    </span>
                    <time
                      dateTime={next.date}
                      className="font-mono text-xs text-muted"
                    >
                      {formatDate(next.date)}
                    </time>
                  </Link>
                ) : (
                  <span className="text-sm text-muted italic">
                    {boundaries.latest}
                  </span>
                )}
              </div>
            </div>
          </nav>
        ) : null}

        <Comments term={canonical} />
      </div>
    </article>
  );
}
