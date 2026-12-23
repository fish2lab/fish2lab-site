"use client";

import { useEffect, useRef, useState } from "react";

type CodeCopyButtonProps = {
  code: string;
  language?: string;
};

export function CodeCopyButton({ code, language }: CodeCopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      return;
    }

    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1600);
  };

  const idleLabel = language ? `Copy ${language} code` : "Copy code";

  return (
    <>
      <button
        type="button"
        onClick={handleCopy}
        className="prose-code-copy"
        data-copied={copied ? "true" : undefined}
        aria-label={copied ? "Copied code to clipboard" : idleLabel}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Copied code to clipboard" : ""}
      </span>
    </>
  );
}
