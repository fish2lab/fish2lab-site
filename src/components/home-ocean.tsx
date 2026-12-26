"use client";

import { useEffect, useSyncExternalStore } from "react";

import { AsciiOcean } from "@/components/ascii-sharks/react";
import { En } from "@/components/bilingual";

const STORAGE_KEY = "fish2lab:motion-paused";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

let memoryPaused: boolean | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function readStoredPaused(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSnapshot(): boolean {
  if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
    return true;
  }
  if (memoryPaused !== null) {
    return memoryPaused;
  }
  return readStoredPaused();
}

function getServerSnapshot(): boolean {
  return false;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  const onMediaChange = () => listener();
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) {
      memoryPaused = event.newValue === null ? null : event.newValue === "true";
      listener();
    }
  };

  media.addEventListener("change", onMediaChange);
  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", onMediaChange);
    window.removeEventListener("storage", onStorage);
  };
}

function setMotionPaused(next: boolean) {
  memoryPaused = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    // Ignore storage errors (e.g. private browsing or blocked storage).
  }
  emit();
}

/**
 * Wraps the front-page ASCII ocean with a keyboard-accessible toggle that
 * pauses/resumes the canvas and the hero's infinite CSS animations.
 */
export function HomeOcean({ className }: { className?: string }) {
  const paused = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    const root = document.documentElement;
    if (paused) {
      root.setAttribute("data-motion", "paused");
    } else {
      root.removeAttribute("data-motion");
    }
  }, [paused]);

  useEffect(() => {
    return () => {
      document.documentElement.removeAttribute("data-motion");
    };
  }, []);

  return (
    <>
      <AsciiOcean theme="light" className={className} paused={paused} visibilitySelector="[data-ocean-visible]" />
      <button
        type="button"
        aria-pressed={paused}
        onClick={() => setMotionPaused(!paused)}
        className="motion-toggle"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className="h-3 w-3 shrink-0"
          fill="currentColor"
        >
          {paused ? (
            <path d="M3 2.25 10 6 3 9.75V2.25Z" />
          ) : (
            <>
              <rect x="2.25" y="2" width="2.5" height="8" />
              <rect x="7.25" y="2" width="2.5" height="8" />
            </>
          )}
        </svg>
        <En>Pause motion</En>
      </button>
    </>
  );
}
