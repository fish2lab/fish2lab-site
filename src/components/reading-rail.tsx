"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { BilingualLabel } from "@/components/bilingual";
import type { TocItem } from "@/lib/reading";

/**
 * The article's side rail, after claude.dev: the title surfaces once the
 * masthead scrolls away, then the section tree with the current section
 * lit, then how far through the text you are. Below xl the rail gives way
 * to an interactive bar under the nav that opens a solid paper drawer with
 * the full section tree, link copy, and back-to-top controls.
 *
 * Progress and the current section are both measured against `#article-body`,
 * so comments and tags under the text don't count as reading.
 */
export function ReadingRail({ title, toc }: { title: string; toc: TocItem[] }) {
  const [active, setActive] = useState<string | null>(null);
  const [titleOn, setTitleOn] = useState(false);
  const [copied, setCopied] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const drawerShellRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const tocHeadingId = useId();
  const copyTimerRef = useRef<number | null>(null);

  const barFillRef = useRef<HTMLSpanElement>(null);
  const meterFillRef = useRef<HTMLSpanElement>(null);
  const barPercentRef = useRef<HTMLSpanElement>(null);
  const railPercentRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const body = document.getElementById("article-body");
    if (!body) return;
    const headings = toc
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);

    let frame = 0;
    let lastPercent = -1;
    const measure = () => {
      frame = 0;
      const rect = body.getBoundingClientRect();
      const span = rect.height - window.innerHeight * 0.6;
      const read = (window.innerHeight * 0.4 - rect.top) / Math.max(span, 1);
      const clamped = Math.min(1, Math.max(0, read));
      const transform = `scaleX(${clamped})`;
      if (barFillRef.current) barFillRef.current.style.transform = transform;
      if (meterFillRef.current) meterFillRef.current.style.transform = transform;

      const percent = Math.round(clamped * 100);
      if (percent !== lastPercent) {
        lastPercent = percent;
        const label = `${String(percent).padStart(2, "0")}%`;
        if (barPercentRef.current) barPercentRef.current.textContent = label;
        if (railPercentRef.current) railPercentRef.current.textContent = label;
      }

      setTitleOn(rect.top < 0);

      const line = window.innerHeight * 0.3;
      let current: string | null = null;
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= line) current = heading.id;
        else break;
      }
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [toc]);

  useEffect(() => {
    if (!drawerOpen) return;

    const shell = drawerShellRef.current;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        toggleRef.current?.focus();
        return;
      }

      if (event.key === "Tab") {
        const toggle = toggleRef.current;
        const items = Array.from(
          drawerRef.current?.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ) ?? [],
        );
        const focusables = toggle ? [toggle, ...items] : items;
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const activeElement = document.activeElement as HTMLElement | null;

        if (event.shiftKey) {
          if (
            !activeElement ||
            activeElement === first ||
            !focusables.includes(activeElement)
          ) {
            event.preventDefault();
            last.focus();
          }
        } else if (
          !activeElement ||
          activeElement === last ||
          !focusables.includes(activeElement)
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!drawerShellRef.current?.contains(event.target as Node)) {
        setDrawerOpen(false);
      }
    };

    const onFocusOut = (event: FocusEvent) => {
      const nextFocus = event.relatedTarget as Node | null;
      if (nextFocus && !drawerShellRef.current?.contains(nextFocus)) {
        setDrawerOpen(false);
      }
    };

    const desktop = window.matchMedia("(min-width: 80rem)");
    const onBreakpoint = () => {
      if (desktop.matches) setDrawerOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    shell?.addEventListener("focusout", onFocusOut);
    desktop.addEventListener("change", onBreakpoint);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      shell?.removeEventListener("focusout", onFocusOut);
      desktop.removeEventListener("change", onBreakpoint);
    };
  }, [drawerOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // The h3s under the section you're in open up; the rest stay folded.
  const { sectionOf, indexById } = useMemo(() => {
    const sections: (string | null)[] = [];
    const map = new Map<string, number>();
    toc.forEach((item, index) => {
      sections.push(item.depth === 2 ? item.id : (sections[index - 1] ?? null));
      map.set(item.id, index);
    });
    return { sectionOf: sections, indexById: map };
  }, [toc]);

  const activeIndex = active !== null ? (indexById.get(active) ?? -1) : -1;
  const openSection = sectionOf[activeIndex];
  const activeText = toc[activeIndex]?.text ?? title;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split("#")[0]);
    } catch {
      return;
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1600);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0 });
    document.getElementById("article-title")?.focus({ preventScroll: true });
    setDrawerOpen(false);
  };

  return (
    <>
      <div ref={drawerShellRef} className="reading-bar-shell xl:hidden">
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={drawerOpen}
          aria-controls="reading-drawer"
          onClick={() => setDrawerOpen((value) => !value)}
          className="reading-bar"
        >
          <span className="sr-only">
            {toc.length > 0 ? "文章目录：" : "文章导航："}
          </span>
          <span className="reading-bar-text">{activeText}</span>
          <span className="reading-bar-meta">
            <span
              ref={barPercentRef}
              aria-hidden="true"
              className="label-caps tabular-nums"
            >
              00%
            </span>
            <svg
              aria-hidden="true"
              className={`reading-bar-chevron ${drawerOpen ? "is-open" : ""}`}
              viewBox="0 0 16 16"
              fill="none"
            >
              <path
                d="M4 6L8 10L12 6"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span
            aria-hidden="true"
            className="reading-bar-fill"
            ref={barFillRef}
          />
        </button>

        <div
          ref={drawerRef}
          id="reading-drawer"
          hidden={!drawerOpen}
          className="reading-drawer neobar neobar-solid"
        >
          {toc.length > 0 ? (
            <nav aria-label="文章目录" className="reading-drawer-nav">
              <p className="label-caps px-4 pt-3.5 pb-1.5">
                <BilingualLabel zh="目录" en="Contents" order="en-zh" />
              </p>
              <ol className="reading-tree reading-drawer-tree">
                {toc.map((item) => (
                  <li key={item.id} data-depth={item.depth}>
                    <a
                      href={`#${item.id}`}
                      aria-current={item.id === active ? "location" : undefined}
                      onClick={() => setDrawerOpen(false)}
                    >
                      <span aria-hidden="true">└</span>
                      {item.text}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}

          <div
            className={`reading-drawer-actions ${
              toc.length > 0 ? "border-t border-rule" : ""
            }`}
          >
            <button
              type="button"
              onClick={copyLink}
              className="reading-action reading-drawer-action"
            >
              <span aria-hidden="true">└</span>
              {copied ? "已复制链接" : "复制链接"}
            </button>
            <button
              type="button"
              onClick={scrollToTop}
              className="reading-action reading-drawer-action"
            >
              <span aria-hidden="true">└</span>
              回到顶部
            </button>
          </div>
        </div>
      </div>

      <aside className="reading-rail hidden xl:flex" aria-label="文章导航">
        <p className={`reading-rail-title ${titleOn ? "is-on" : ""}`}>{title}</p>

        {toc.length > 0 ? (
          <nav className="flex flex-col gap-3" aria-labelledby={tocHeadingId}>
            <p id={tocHeadingId} className="label-caps">
              <BilingualLabel zh="目录" en="Contents" order="en-zh" />
            </p>
            <ol className="reading-tree">
              {toc.map((item, index) => {
                if (item.depth === 3 && sectionOf[index] !== openSection) {
                  return null;
                }
                return (
                  <li key={item.id} data-depth={item.depth}>
                    <a
                      href={`#${item.id}`}
                      aria-current={item.id === active ? "location" : undefined}
                    >
                      <span aria-hidden="true">└</span>
                      {item.text}
                    </a>
                  </li>
                );
              })}
            </ol>
          </nav>
        ) : null}

        <div className="flex items-center gap-3">
          <div className="reading-meter" aria-hidden="true">
            <span ref={meterFillRef} />
          </div>
          <span ref={railPercentRef} className="label-caps tabular-nums">
            00%
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <button type="button" onClick={copyLink} className="reading-action">
            <span aria-hidden="true">└</span>
            {copied ? "已复制链接" : "复制链接"}
          </button>
          <button
            type="button"
            onClick={scrollToTop}
            className="reading-action"
          >
            <span aria-hidden="true">└</span>
            回到顶部
          </button>
        </div>
      </aside>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "已复制链接" : ""}
      </span>
    </>
  );
}
