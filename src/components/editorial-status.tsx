import Link from "next/link";

import { PageShell } from "@/components/page-shell";
import { navLinks } from "@/lib/site";

const RECOVERY_LINKS = [
  { label: "Home", labelZh: "首页", href: "/" },
  ...navLinks,
  { label: "Tags", labelZh: "标签", href: "/tags" },
] as const;

export function EditorialStatus({
  kicker,
  title,
  titleZh,
  description,
  descriptionZh,
  onRetry,
}: {
  kicker: string;
  title: string;
  titleZh: string;
  description: string;
  descriptionZh: string;
  onRetry?: () => void;
}) {
  return (
    <PageShell
      kicker={kicker}
      title={title}
      titleZh={titleZh}
      measure="index"
      bodyClassName="reveal reveal-1 pt-12 pb-20 lg:pb-24"
    >
      <div className="max-w-[36.25rem]">
        <div className="space-y-2.5">
          <p lang="en" className="font-serif text-lg leading-[1.65] text-ink">
            {description}
          </p>
          <p className="font-serif text-base leading-[1.7] text-muted">
            {descriptionZh}
          </p>
        </div>

        {onRetry ? (
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 border border-ink bg-ink px-5 py-2.5 font-serif text-base text-paper transition-colors hover:border-accent hover:bg-accent focus-visible:border-accent focus-visible:bg-accent"
            >
              <span lang="en">Try again</span>
              <span aria-hidden="true" className="text-paper/60">
                /
              </span>
              <span>重试</span>
            </button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 border border-rule bg-paper px-5 py-2.5 font-serif text-base text-ink transition-colors hover:border-ink hover:bg-surface focus-visible:border-ink focus-visible:bg-surface"
            >
              <span lang="en">Return Home</span>
              <span aria-hidden="true" className="text-muted">
                /
              </span>
              <span className="text-muted">返回首页</span>
            </Link>
          </div>
        ) : null}

        <nav aria-label="Continue reading" className="mt-14">
          <h2 className="label-sm mb-4">CONTINUE READING / 继续浏览</h2>
          <ul className="divide-y divide-rule border-y border-rule">
            {RECOVERY_LINKS.map(({ label, labelZh, href }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group flex min-h-11 items-center justify-between gap-4 py-4 font-serif text-base text-ink transition-colors hover:text-accent focus-visible:text-accent"
                >
                  <span lang="en">{label}</span>
                  <span className="inline-flex items-center gap-1.5 text-muted transition-colors group-hover:text-accent group-focus-visible:text-accent">
                    <span>{labelZh}</span>
                    <span aria-hidden="true" className="cta-arrow">
                      →
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </PageShell>
  );
}
