"use client";

import { HTML_LANG } from "@/lib/site";

const SERIF_FONT =
  'Gelasio, Georgia, "Times New Roman", "Songti SC", "STSong", serif';
const MONO_FONT =
  '"Ubuntu Mono", "SFMono-Regular", Consolas, "Songti SC", "STSong", monospace';

/* Self-contained styles for when RootLayout (and globals.css) fails to render. */
const GLOBAL_ERROR_CSS = `
:focus-visible {
  outline: 2px solid #b71c1c;
  outline-offset: 3px;
}
#main-content:focus:not(:focus-visible) {
  outline: none;
}
.global-error-retry {
  border: 1px solid #26231f;
  background-color: #26231f;
  color: #faf8f4;
  transition: background-color 150ms ease, border-color 150ms ease;
}
.global-error-retry:hover,
.global-error-retry:focus-visible {
  border-color: #b71c1c;
  background-color: #b71c1c;
}
.global-error-home {
  border: 1px solid #ddd6ca;
  background-color: #faf8f4;
  color: #26231f;
  transition: background-color 150ms ease, border-color 150ms ease;
}
.global-error-home:hover,
.global-error-home:focus-visible {
  border-color: #26231f;
  background-color: #f5f3ee;
}
@media (prefers-reduced-motion: reduce) {
  .global-error-retry,
  .global-error-home {
    transition-duration: 0.01ms !important;
  }
}
`;

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang={HTML_LANG} style={{ height: "100%" }}>
      <head>
        <title>Error — fish²lab</title>
        <style dangerouslySetInnerHTML={{ __html: GLOBAL_ERROR_CSS }} />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#faf8f4",
          color: "#26231f",
          fontFamily: SERIF_FONT,
          fontSize: "16px",
          lineHeight: 1.7,
          WebkitFontSmoothing: "antialiased",
        }}
      >
        <main
          id="main-content"
          tabIndex={-1}
          style={{
            flex: 1,
            width: "100%",
            maxWidth: "60rem",
            margin: "0 auto",
            padding: "4rem 1.5rem 5rem",
            boxSizing: "border-box",
          }}
        >
          <header
            style={{
              borderBottom: "1px solid #ddd6ca",
              paddingBottom: "2.5rem",
            }}
          >
            <p
              style={{
                margin: "0 0 1rem",
                fontFamily: MONO_FONT,
                fontSize: "0.75rem",
                letterSpacing: "0.24em",
                textTransform: "uppercase",
                color: "#b71c1c",
              }}
            >
              Error / 页面出错
            </p>
            <h1
              lang="en"
              style={{
                margin: 0,
                fontFamily: SERIF_FONT,
                fontSize: "clamp(2rem, 5vw, 3rem)",
                fontWeight: 400,
                lineHeight: 1.15,
                letterSpacing: "0.01em",
                color: "#26231f",
              }}
            >
              Something Went Wrong
            </h1>
            <p
              style={{
                margin: "0.75rem 0 0",
                fontSize: "1.125rem",
                color: "#696259",
              }}
            >
              页面加载时遇到意外错误
            </p>
          </header>

          <section style={{ maxWidth: "36.25rem", paddingTop: "3rem" }}>
            <p
              lang="en"
              style={{
                margin: "0 0 0.625rem",
                fontSize: "1.125rem",
                lineHeight: 1.65,
                color: "#26231f",
              }}
            >
              An unexpected error interrupted the application. You can try
              again or return to the home page.
            </p>
            <p
              style={{
                margin: 0,
                fontSize: "1rem",
                lineHeight: 1.7,
                color: "#696259",
              }}
            >
              站点遇到了意外错误。你可以重试当前页面，或返回首页继续浏览。
            </p>

            <div
              style={{
                marginTop: "2rem",
                display: "flex",
                flexWrap: "wrap",
                gap: "0.75rem",
              }}
            >
              <button
                type="button"
                onClick={reset}
                className="global-error-retry"
                style={{
                  minHeight: "44px",
                  padding: "0.625rem 1.25rem",
                  borderRadius: 0,
                  fontFamily: SERIF_FONT,
                  fontSize: "1rem",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  cursor: "pointer",
                }}
              >
                <span lang="en">Try again</span>
                <span
                  aria-hidden="true"
                  style={{ color: "rgba(250, 248, 244, 0.6)" }}
                >
                  /
                </span>
                <span>重试</span>
              </button>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- hard navigation resets a failed root layout */}
              <a
                href="/"
                className="global-error-home"
                style={{
                  minHeight: "44px",
                  padding: "0.625rem 1.25rem",
                  borderRadius: 0,
                  fontFamily: SERIF_FONT,
                  fontSize: "1rem",
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  boxSizing: "border-box",
                }}
              >
                <span lang="en">Return Home</span>
                <span aria-hidden="true" style={{ color: "#696259" }}>
                  /
                </span>
                <span style={{ color: "#696259" }}>返回首页</span>
              </a>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
