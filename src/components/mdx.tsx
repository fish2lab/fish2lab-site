import Link from "next/link";
import { MDXRemote } from "next-mdx-remote/rsc";
import rehypeSlug from "rehype-slug";
import remarkCjkFriendly from "remark-cjk-friendly";
import remarkGfm from "remark-gfm";

import { GroundedImg } from "@/components/grounded-img";
import rehypeCjkSpacing from "@/lib/cjk-spacing";
import rehypeCjkQuotes from "@/lib/rehype-cjk-quotes";
import { getResearchImage } from "@/lib/research-images.generated";

const RESEARCH_IMAGE_SIZES = "(max-width: 752px) calc(100vw - 3rem), 704px";

function GroundedImage({
  src,
  alt = "",
  width,
  height,
  srcSet,
  sizes,
  ...props
}: React.ComponentProps<"img">) {
  if (typeof src !== "string") return null;

  const entry = getResearchImage(src);
  const intrinsicWidth = Number(width) || entry?.width || 1600;
  const intrinsicHeight = Number(height) || entry?.height || 1067;

  /* .plate-ground lays the shimmering ground behind the picture while it
     loads — see "Image ground" in globals.css. */
  return (
    <GroundedImg
      as="span"
      frameClassName="plate-ground"
      src={entry?.src ?? src}
      srcSet={srcSet ?? entry?.srcSet}
      sizes={sizes ?? (entry ? RESEARCH_IMAGE_SIZES : undefined)}
      alt={alt}
      width={intrinsicWidth}
      height={intrinsicHeight}
      loading="lazy"
      decoding="async"
      className="h-auto w-full"
      {...props}
    />
  );
}

type ContentImageProps = React.ComponentProps<"img"> & {
  caption?: string;
};

function ContentImage({
  src,
  alt = "",
  caption,
  ...props
}: ContentImageProps) {
  if (typeof src !== "string") return null;

  const captionText = caption?.trim();

  if (!captionText) {
    return <GroundedImage src={src} alt={alt} {...props} />;
  }

  return (
    <figure>
      <GroundedImage src={src} alt={alt} {...props} />
      <figcaption>{captionText}</figcaption>
    </figure>
  );
}

type CalloutVariant = "abstract" | "note" | "warning";

const CALLOUT_LABELS: Record<CalloutVariant, string> = {
  abstract: "Abstract",
  note: "Note",
  warning: "Warning",
};

type CalloutProps = {
  variant?: CalloutVariant;
  label?: string;
  children: React.ReactNode;
};

function Callout({ variant = "note", label, children }: CalloutProps) {
  const heading = label?.trim() || CALLOUT_LABELS[variant];

  return (
    <aside
      className="prose-callout"
      data-variant={variant}
      aria-label={heading}
    >
      <p className="prose-callout-label">{heading}</p>
      <div className="prose-callout-body">{children}</div>
    </aside>
  );
}

/**
 * Typography lives in the `.prose` class in globals.css. The only overrides
 * that aren't pure typography are framework-aware primitives (next/link),
 * grounding pictures with .plate-ground, callouts, and keyboard-scrollable
 * wrappers for wide tables and code blocks.
 */
const components = {
  a: ({ href = "", ...props }: React.ComponentProps<"a">) => {
    const isInternal = href.startsWith("/") || href.startsWith("#");

    return isInternal ? (
      <Link href={href} {...props} />
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props} />
    );
  },

  pre: (props: React.ComponentProps<"pre">) => (
    <pre tabIndex={0} role="region" aria-label="Code block" {...props} />
  ),

  table: (props: React.ComponentProps<"table">) => (
    <div
      className="prose-table"
      tabIndex={0}
      role="region"
      aria-label="Scrollable table"
    >
      <table {...props} />
    </div>
  ),

  img: GroundedImage,
  ContentImage,
  Callout,
};

export function Mdx({ source }: { source: string }) {
  return (
    <div className="prose">
      <MDXRemote
        source={source}
        components={components}
        options={{
          mdxOptions: {
            remarkPlugins: [remarkGfm, remarkCjkFriendly],
            rehypePlugins: [rehypeSlug, rehypeCjkSpacing, rehypeCjkQuotes],
          },
        }}
      />
    </div>
  );
}
