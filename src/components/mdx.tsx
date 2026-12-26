import { isValidElement } from "react";
import Link from "next/link";
import { MDXRemote } from "next-mdx-remote/rsc";
import rehypePrettyCode, {
  type Options as RehypePrettyCodeOptions,
} from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import remarkCjkFriendly from "remark-cjk-friendly";
import remarkGfm from "remark-gfm";

import { CodeCopyButton } from "@/components/code-copy-button";
import { GroundedImg } from "@/components/grounded-img";
import rehypeCjkSpacing from "@/lib/cjk-spacing";
import rehypeCjkQuotes from "@/lib/rehype-cjk-quotes";
import { getResearchImage } from "@/lib/research-images.generated";
import {
  EDITORIAL_SHIKI_THEME,
  getEditorialHighlighter,
} from "@/lib/shiki-editorial-theme";

const RESEARCH_IMAGE_SIZES = "(max-width: 752px) calc(100vw - 3rem), 704px";

const REHYPE_PRETTY_CODE_OPTIONS: RehypePrettyCodeOptions = {
  theme: EDITORIAL_SHIKI_THEME,
  keepBackground: false,
  bypassInlineCode: true,
  grid: false,
  getHighlighter: getEditorialHighlighter,
};

function extractText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join("");
  }
  if (isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return "";
}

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

type HeadingTag = "h2" | "h3" | "h4";

function HeadingWithAnchor({
  as: Tag,
  id,
  className,
  children,
  ...props
}: React.ComponentProps<"h2"> & { as: HeadingTag }) {
  const headingText = extractText(children).trim();

  return (
    <Tag
      id={id}
      className={className ? `prose-heading ${className}` : "prose-heading"}
      {...props}
    >
      {children}
      {id ? (
        <a
          href={`#${id}`}
          className="prose-heading-anchor"
          aria-label={
            headingText ? `Permalink to ${headingText}` : "Permalink to section"
          }
        >
          <span aria-hidden="true">#</span>
        </a>
      ) : null}
    </Tag>
  );
}

type CodePreProps = React.ComponentProps<"pre"> & {
  "data-language"?: string;
  "data-theme"?: string;
};

function CodeBlock({ children, ...props }: CodePreProps) {
  const rawLang = props["data-language"]?.trim();
  const language =
    rawLang && rawLang !== "plaintext" && rawLang !== "text"
      ? rawLang
      : undefined;
  const rawCode = extractText(children).replace(/\n$/, "");

  return (
    <div className="prose-code-block" data-language={language}>
      <div className="prose-code-header">
        {language ? (
          <span className="prose-code-lang">{language}</span>
        ) : null}
        <CodeCopyButton code={rawCode} language={language} />
      </div>
      <pre
        tabIndex={0}
        role="region"
        aria-label={language ? `${language} code block` : "Code block"}
        {...props}
      >
        {children}
      </pre>
    </div>
  );
}

/**
 * Typography lives in the `.prose` class in globals.css. The only overrides
 * that aren't pure typography are framework-aware primitives (next/link),
 * grounding pictures with .plate-ground, callouts, heading permalinks, and
 * keyboard-scrollable wrappers for wide tables and code blocks.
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

  h2: (props: React.ComponentProps<"h2">) => (
    <HeadingWithAnchor as="h2" {...props} />
  ),
  h3: (props: React.ComponentProps<"h3">) => (
    <HeadingWithAnchor as="h3" {...props} />
  ),
  h4: (props: React.ComponentProps<"h4">) => (
    <HeadingWithAnchor as="h4" {...props} />
  ),

  pre: CodeBlock,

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
            rehypePlugins: [
              rehypeSlug,
              [rehypePrettyCode, REHYPE_PRETTY_CODE_OPTIONS],
              rehypeCjkSpacing,
              rehypeCjkQuotes,
            ],
          },
        }}
      />
    </div>
  );
}
