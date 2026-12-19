import clsx from "clsx";

export type MetaItem = {
  term: string;
  desc: React.ReactNode;
  href?: string;
};

export type MetaListVariant =
  | "stacked"
  | "inline"
  | "tabular"
  | "dashed"
  | "grid";

const LIST_CLASSES: Record<MetaListVariant, string> = {
  stacked: "flex flex-col gap-4 border-t border-rule pt-6",
  inline: "flex flex-col border-t border-rule",
  tabular: "flex flex-col border-t border-rule",
  dashed: "flex flex-col",
  grid: "meta-grid",
};

const ROW_CLASSES: Record<MetaListVariant, string | undefined> = {
  stacked: "flex flex-col gap-1",
  inline:
    "flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rule py-2.5 last:border-b-0",
  tabular:
    "flex flex-col gap-1 border-b border-rule py-3 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-8",
  dashed:
    "flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-dashed border-rule/70 py-3 first:pt-0 last:border-b-0",
  grid: undefined,
};

const TERM_CLASSES: Record<MetaListVariant, string> = {
  stacked: "label-caps",
  inline: "label-caps",
  tabular: "label-caps sm:w-32 sm:shrink-0",
  dashed: "font-serif",
  grid: "label-caps",
};

const DESC_CLASSES: Record<MetaListVariant, string | undefined> = {
  stacked: "text-ink-soft",
  inline: "text-sm text-ink-soft",
  tabular: "min-w-0 text-sm break-words text-ink-soft",
  dashed: "label-caps",
  grid: undefined,
};

/**
 * Shared definition list for metadata blocks across Home, /about, /friends,
 * and article headers.
 */
export function MetaList({
  items,
  variant = "stacked",
  lang,
  className,
}: {
  items: MetaItem[];
  lang?: string;
  variant?: MetaListVariant;
  className?: string;
}) {
  if (items.length === 0) return null;

  return (
    <dl lang={lang} className={clsx(LIST_CLASSES[variant], className)}>
      {items.map((item) => (
        <div key={item.term} className={ROW_CLASSES[variant]}>
          <dt className={TERM_CLASSES[variant]}>{item.term}</dt>
          <dd className={DESC_CLASSES[variant]}>
            {variant === "grid" ? <span aria-hidden="true">└</span> : null}
            {item.href ? (
              <a href={item.href} className="link">
                {item.desc}
              </a>
            ) : (
              item.desc
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
