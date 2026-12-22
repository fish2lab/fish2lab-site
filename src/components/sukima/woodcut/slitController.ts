import { K, clamp, drawSlit, tick, type SlitColors } from './draw';

export const FPS = 8;
export const DPR_MAX = 2;
export const OPEN_EPSILON = 0.001;

type SlitColorVar = '--wc-slit' | '--wc-slit-line' | '--wc-slit-iris' | '--wc-slit-bow' | '--wc-slit-bow-line' | '--wc-slit-rim';

export function readColors(el: Element): SlitColors {
  const cs = getComputedStyle(el);
  const v = (name: SlitColorVar, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  const rim = v('--wc-slit-rim', 'none');
  return {
    slit: v('--wc-slit', K.ink),
    line: v('--wc-slit-line', K.paper),
    iris: v('--wc-slit-iris', K.plum),
    bow: v('--wc-slit-bow', K.ink),
    bowLine: v('--wc-slit-bow-line', K.paper),
    rim: rim === 'none' || rim === 'transparent' ? null : rim,
  };
}

export interface SlitParams {
  seed: number;
  eyes: number;
  glance: number;
}

export interface SlitControllerInit {
  open: number;
  visible: boolean;
  moving: boolean;
  params: SlitParams;
}

/**
 * Manages SukimaSlit's canvas rendering loop, cached CSS-variable theme colors,
 * and 8 Hz jitter interval gated on viewport visibility, tab visibility, motion
 * preference, and open state.
 */
export class SlitController {
  private size = { w: 0, h: 0 };
  private t0: number;
  private frameId = 0;
  private intervalId: number | null = null;
  /** 画布现在是空的（缝合着时不必每拍都清一次） */
  private blank = true;
  private colors: SlitColors | null = null;
  private open: number;
  private visible: boolean;
  private moving: boolean;
  private params: SlitParams;
  private ro: ResizeObserver;
  private mo: MutationObserver;
  private disposed = false;

  constructor(
    private root: Element,
    private canvas: HTMLCanvasElement,
    init: SlitControllerInit,
  ) {
    this.open = init.open;
    this.visible = init.visible;
    this.moving = init.moving;
    this.params = { ...init.params };
    this.t0 = performance.now();

    this.ro = new ResizeObserver(([entry]) => {
      if (!entry || this.disposed) return;
      const box = entry.contentBoxSize?.[0];
      this.size = box
        ? { w: box.inlineSize, h: box.blockSize }
        : { w: entry.contentRect.width, h: entry.contentRect.height };
      this.draw();
    });
    this.ro.observe(root);

    // 深浅色切换时颜色变了
    this.mo = new MutationObserver(() => {
      if (this.disposed) return;
      this.colors = readColors(this.root);
      this.schedule();
    });
    this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.syncTimer(true);
  }

  private shouldRunInterval(): boolean {
    return !this.disposed && this.visible && this.moving && !document.hidden && this.open > OPEN_EPSILON;
  }

  private syncTimer(drawImmediately: boolean): void {
    if (this.shouldRunInterval()) {
      if (this.intervalId === null) {
        if (drawImmediately) this.draw();
        this.intervalId = window.setInterval(this.draw, 1000 / FPS);
      }
    } else if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private onVisibilityChange = (): void => {
    this.syncTimer(true);
  };

  draw = (): void => {
    if (this.disposed) return;
    const { w, h } = this.size;
    if (w < 2 || h < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    const o = clamp(this.open, 0, 1);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw; // 改尺寸会清空画布
      this.canvas.height = ph;
      this.blank = true;
    }
    if (o <= OPEN_EPSILON && this.blank) return;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    this.blank = o <= OPEN_EPSILON;
    if (this.blank) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = this.moving ? (performance.now() - this.t0) / 1000 : 0;
    const { seed, eyes, glance } = this.params;
    // 蝴蝶结在两端占的地方：结的大小 = 22 × (缝半宽 / 110)，往外伸约 1.3 倍
    const HW = h * 0.43;
    const bow = 22 * (HW / 110);
    const colors = this.colors ?? (this.colors = readColors(this.root));
    drawSlit(ctx, {
      cx: w / 2,
      cy: h / 2,
      halfLen: Math.max(4, w / 2 - bow * 1.35 - 3),
      halfWidth: HW,
      open: o,
      t,
      jitter: this.moving ? tick(t, FPS) : 0,
      seed,
      eyes,
      glance,
      alive: this.moving,
      colors,
    });
  };

  schedule = (): void => {
    if (this.disposed || this.frameId) return;
    this.frameId = requestAnimationFrame(() => {
      this.frameId = 0;
      this.draw();
    });
  };

  setOpen(open: number): void {
    this.open = open;
    this.syncTimer(false);
    this.schedule();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.syncTimer(true);
  }

  setMoving(moving: boolean): void {
    this.moving = moving;
    this.syncTimer(true);
    this.schedule();
  }

  setParams(params: SlitParams): void {
    this.params = { ...params };
    this.schedule();
  }

  invalidateColors(): void {
    this.colors = null;
    this.schedule();
  }

  destroy(): void {
    this.disposed = true;
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      this.frameId = 0;
    }
    this.ro.disconnect();
    this.mo.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }
}
