import { AsciiRenderer, type OceanTheme } from "./renderer";
import { World, type SharkSpec } from "./world";

const STEP = 1 / 60;
const MAX_STEPS = 4;

const GENERIC_FONT_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "emoji",
  "math",
  "fangsong",
]);

/**
 * Extracts the primary webfont family from a computed CSS `font-family` stack,
 * skipping synthetic `* Fallback` entries and CSS generic font families.
 */
export function resolvePrimaryWebfont(fontFamily: string): string | null {
  for (const rawEntry of fontFamily.split(",")) {
    const trimmed = rawEntry.trim();
    if (!trimmed) continue;
    const unquoted = trimmed.replace(/^(['"])(.*)\1$/, "$2").trim();
    if (!unquoted) continue;
    if (GENERIC_FONT_FAMILIES.has(unquoted.toLowerCase())) continue;
    if (/(?:^|[\s_-])fallback(?:$|[\s_-])/i.test(unquoted)) continue;
    return `"${unquoted.replace(/"/g, '\\"')}"`;
  }
  return null;
}

export interface OceanEngineOptions {
  /**
   * Transparent regions where the ocean canvas peeks through the page.
   * When provided and non-empty, the engine pauses whenever none of these
   * targets intersect the viewport (e.g. when an opaque band covers it).
   */
  paused?: boolean;
  visibilityTargets?: string | Iterable<Element>;
}

/**
 * Wires World + AsciiRenderer to a canvas: fixed-timestep loop, resize,
 * pointer input, pausing off-screen or in hidden tabs, and prefers-reduced-motion.
 */
export class OceanEngine {
  private world: World;
  private renderer: AsciiRenderer;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private paused: boolean;
  private inViewport = true;
  private tabVisible = true;
  private intersectingTargets = new Set<Element>();
  private reducedMotion: MediaQueryList;
  private resizeObserver: ResizeObserver;
  private intersectionObserver: IntersectionObserver;
  private disposed = false;

  constructor(
    private canvas: HTMLCanvasElement,
    sharks?: SharkSpec[],
    theme: OceanTheme = "dark",
    options?: OceanEngineOptions,
  ) {
    this.paused = options?.paused ?? false;
    this.world = new World(sharks);
    // The light theme paints the canvas's own CSS background, so it can sit on the page's paper.
    const css = getComputedStyle(canvas).backgroundColor;
    const ground = theme === "light" && css && css !== "rgba(0, 0, 0, 0)" && css !== "transparent" ? css : undefined;
    this.renderer = new AsciiRenderer(canvas, theme, ground);
    this.renderer.setFontFamily(getComputedStyle(canvas).fontFamily);
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.tabVisible = !document.hidden;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);

    const resolvedTargets: Element[] = [];
    if (options?.visibilityTargets) {
      const raw =
        typeof options.visibilityTargets === "string"
          ? document.querySelectorAll(options.visibilityTargets)
          : options.visibilityTargets;
      for (const el of raw) resolvedTargets.push(el);
    }
    const observedTargets = resolvedTargets.length > 0 ? resolvedTargets : [canvas];

    const vh = window.innerHeight || document.documentElement.clientHeight;
    const vw = window.innerWidth || document.documentElement.clientWidth;
    for (const target of observedTargets) {
      const rect = target.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < vh && rect.right > 0 && rect.left < vw) {
        this.intersectingTargets.add(target);
      }
    }
    this.inViewport = this.intersectingTargets.size > 0;

    this.intersectionObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          this.intersectingTargets.add(entry.target);
        } else {
          this.intersectingTargets.delete(entry.target);
        }
      }
      this.inViewport = this.intersectingTargets.size > 0;
      this.schedule();
    });
    for (const target of observedTargets) {
      this.intersectionObserver.observe(target);
    }

    document.addEventListener("visibilitychange", this.onVisibilityChange);
    this.reducedMotion.addEventListener("change", this.onMotionPreference);
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
    window.addEventListener("pointerdown", this.onPointerDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", this.onPointerLeave);
    window.addEventListener("blur", this.onPointerLeave);

    this.resize();
    // Canvas text can't trigger a webfont load; once the primary mono face is in, redraw.
    const primaryFont = resolvePrimaryWebfont(getComputedStyle(canvas).fontFamily);
    if (primaryFont && document.fonts?.load) {
      document.fonts
        .load(`600 16px ${primaryFont}`)
        .then(() => {
          if (!this.disposed && this.isPaused()) this.drawStill();
        })
        .catch(() => {});
    }
    this.schedule();
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (this.disposed) return;
    if (this.isPaused()) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.drawStill();
    } else {
      this.schedule();
    }
  }

  destroy() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    this.intersectingTargets.clear();
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.reducedMotion.removeEventListener("change", this.onMotionPreference);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerdown", this.onPointerDown);
    document.documentElement.removeEventListener("pointerleave", this.onPointerLeave);
    window.removeEventListener("blur", this.onPointerLeave);
  }

  private isPaused() {
    return this.paused || this.disposed || !this.inViewport || !this.tabVisible || this.reducedMotion.matches;
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.resize(rect.width, rect.height, dpr);
    this.world.resize(rect.width, rect.height, this.renderer.cellWidth, this.renderer.cellHeight);
    if (this.isPaused()) this.drawStill();
  }

  private schedule() {
    if (this.isPaused()) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.world.pointer.active = false;
      return;
    }
    if (this.raf !== 0) return;
    this.acc = 0;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (this.isPaused()) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < MAX_STEPS) {
      this.world.step(STEP);
      this.acc -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS) this.acc = 0;
    this.renderer.render(this.world, dt);
    if (!this.isPaused()) {
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  /** Reduced motion: let the ecosystem settle, then show a single frame. */
  private drawStill() {
    if (this.world.time < 4) {
      for (let i = 0; i < 240; i++) this.world.step(STEP);
    }
    this.renderer.render(this.world, STEP);
  }

  private onVisibilityChange = () => {
    this.tabVisible = !document.hidden;
    this.schedule();
  };

  private onMotionPreference = () => {
    if (this.isPaused()) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.world.pointer.active = false;
      this.drawStill();
    } else {
      this.schedule();
    }
  };

  private toLocal(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    return { x, y, inside };
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.isPaused()) return;
    const { x, y, inside } = this.toLocal(e);
    const p = this.world.pointer;
    p.x = x;
    p.y = y;
    p.active = inside && e.pointerType !== "touch";
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.isPaused()) return;
    const { x, y, inside } = this.toLocal(e);
    if (inside) this.world.splash(x, y);
  };

  private onPointerLeave = () => {
    this.world.pointer.active = false;
  };
}
