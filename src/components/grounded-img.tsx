"use client";

import { useEffect, useRef } from "react";

type GroundedImgProps = React.ComponentProps<"img"> & {
  as?: "div" | "span";
  frameClassName: string;
};

/**
 * Wraps an `<img>` in a `.framed` or `.plate-ground` skeleton container and
 * sets `data-loaded` on the wrapper once the image finishes loading or errors,
 * stopping the `ground-sweep` shimmer animation.
 *
 * Kept as a client component so eager images (LCP, first gallery frames) stay
 * out of the RSC payload and do not trigger unused preload hints on pages that
 * merely prefetch a `<Link>` here — the same boundary `EagerImg` provides.
 * The `<img>` itself is never hidden (`opacity: 0` would cause Chromium to
 * defer lazy fetches).
 */
export function GroundedImg({
  as = "div",
  frameClassName,
  onLoad,
  onError,
  ref: externalRef,
  ...imgProps
}: GroundedImgProps) {
  const wrapperRef = useRef<HTMLElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const setWrapperRef = (node: HTMLElement | null) => {
    wrapperRef.current = node;
  };

  const setImgRef = (node: HTMLImageElement | null) => {
    imgRef.current = node;
    if (typeof externalRef === "function") {
      externalRef(node);
    } else if (externalRef) {
      externalRef.current = node;
    }
  };

  const markLoaded = () => {
    wrapperRef.current?.setAttribute("data-loaded", "");
  };

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const img = imgRef.current;
    if (!wrapper || !img) return;
    if (img.complete) {
      wrapper.setAttribute("data-loaded", "");
    } else {
      wrapper.removeAttribute("data-loaded");
    }
  }, [imgProps.src]);

  const image = (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img
      ref={setImgRef}
      {...imgProps}
      onLoad={(event) => {
        markLoaded();
        onLoad?.(event);
      }}
      onError={(event) => {
        markLoaded();
        onError?.(event);
      }}
    />
  );

  if (as === "span") {
    return (
      <span ref={setWrapperRef} className={frameClassName}>
        {image}
      </span>
    );
  }

  return (
    <div ref={setWrapperRef} className={frameClassName}>
      {image}
    </div>
  );
}
