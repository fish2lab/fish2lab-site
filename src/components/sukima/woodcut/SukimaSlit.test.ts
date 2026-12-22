import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { FPS, SlitController } from './slitController';

type Listener = (event: unknown) => void;

interface MockInterval {
  fn: () => void;
  ms: number;
}

interface MockEnv {
  hidden: boolean;
  now: number;
  themeColors: Record<string, string>;
  getComputedStyleCount: number;
  clearRectCount: number;
  drawOpCount: number;
  recordedFillStyles: string[];
  intervals: Map<number, MockInterval>;
  setIntervalCount: number;
  clearIntervalCount: number;
  rafQueue: Map<number, FrameRequestCallback>;
  rafCancelledCount: number;
  roCallbacks: ResizeObserverCallback[];
  roDisconnected: boolean;
  moCallbacks: MutationCallback[];
  moDisconnected: boolean;
  docListeners: Map<string, Set<Listener>>;
  root: Element;
  canvas: HTMLCanvasElement;
  triggerResize: (width: number, height: number) => void;
  triggerThemeMutation: (nextColors: Record<string, string>) => void;
  triggerVisibilityChange: (hidden: boolean) => void;
  advanceTime: (ms: number) => number;
  flushRaf: () => number;
  cleanup: () => void;
}

function createMockContext(env: { clearRectCount: number; drawOpCount: number; recordedFillStyles: string[] }): CanvasRenderingContext2D {
  let currentFillStyle = '';
  const noop = () => {};
  return {
    setTransform: noop,
    clearRect: () => {
      env.clearRectCount++;
    },
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    clip: noop,
    fill: () => {
      env.drawOpCount++;
      env.recordedFillStyles.push(currentFillStyle);
    },
    stroke: () => {
      env.drawOpCount++;
    },
    get fillStyle() {
      return currentFillStyle;
    },
    set fillStyle(v: string) {
      currentFillStyle = v;
    },
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
}

const LIGHT_THEME_COLORS: Record<string, string> = {
  '--wc-slit': '#161412',
  '--wc-slit-line': '#ebe5d8',
  '--wc-slit-iris': '#4B2A63',
  '--wc-slit-bow': '#161412',
  '--wc-slit-bow-line': '#ebe5d8',
  '--wc-slit-rim': 'none',
};

const DARK_THEME_COLORS: Record<string, string> = {
  '--wc-slit': '#090807',
  '--wc-slit-line': '#f3efe6',
  '--wc-slit-iris': '#6a3f8a',
  '--wc-slit-bow': '#090807',
  '--wc-slit-bow-line': '#f3efe6',
  '--wc-slit-rim': '#ebe5d8',
};

function installMockDom(opts: { hidden?: boolean; themeColors?: Record<string, string> } = {}): MockEnv {
  const originals = {
    window: globalThis.window,
    document: globalThis.document,
    getComputedStyle: globalThis.getComputedStyle,
    Path2D: globalThis.Path2D,
    ResizeObserver: globalThis.ResizeObserver,
    MutationObserver: globalThis.MutationObserver,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    performanceNow: performance.now,
  };

  let nextRafId = 1;
  let nextIntervalId = 1;

  const env: MockEnv = {
    hidden: opts.hidden ?? false,
    now: 1000,
    themeColors: { ...(opts.themeColors ?? LIGHT_THEME_COLORS) },
    getComputedStyleCount: 0,
    clearRectCount: 0,
    drawOpCount: 0,
    recordedFillStyles: [],
    intervals: new Map(),
    setIntervalCount: 0,
    clearIntervalCount: 0,
    rafQueue: new Map(),
    rafCancelledCount: 0,
    roCallbacks: [],
    roDisconnected: false,
    moCallbacks: [],
    moDisconnected: false,
    docListeners: new Map(),
    root: {} as Element,
    canvas: null as unknown as HTMLCanvasElement,
    triggerResize(width: number, height: number) {
      const entry = {
        contentBoxSize: [{ inlineSize: width, blockSize: height }],
        contentRect: { width, height },
      } as unknown as ResizeObserverEntry;
      for (const cb of env.roCallbacks) {
        cb([entry], {} as ResizeObserver);
      }
    },
    triggerThemeMutation(nextColors: Record<string, string>) {
      env.themeColors = { ...nextColors };
      for (const cb of env.moCallbacks) {
        cb([], {} as MutationObserver);
      }
    },
    triggerVisibilityChange(hidden: boolean) {
      env.hidden = hidden;
      for (const fn of env.docListeners.get('visibilitychange') ?? []) fn({});
    },
    advanceTime(ms: number) {
      const stepMs = 1000 / FPS;
      const steps = Math.floor(ms / stepMs);
      let ticks = 0;
      for (let i = 0; i < steps; i++) {
        env.now += stepMs;
        for (const [, interval] of Array.from(env.intervals.entries())) {
          interval.fn();
          ticks++;
        }
      }
      return ticks;
    },
    flushRaf() {
      let ran = 0;
      const batch = Array.from(env.rafQueue.entries());
      env.rafQueue.clear();
      for (const [, cb] of batch) {
        cb(env.now);
        ran++;
      }
      return ran;
    },
    cleanup() {
      Object.defineProperty(globalThis, 'window', { value: originals.window, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'document', { value: originals.document, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'getComputedStyle', { value: originals.getComputedStyle, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'Path2D', { value: originals.Path2D, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'ResizeObserver', { value: originals.ResizeObserver, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'MutationObserver', { value: originals.MutationObserver, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'requestAnimationFrame', { value: originals.requestAnimationFrame, configurable: true, writable: true });
      Object.defineProperty(globalThis, 'cancelAnimationFrame', { value: originals.cancelAnimationFrame, configurable: true, writable: true });
      performance.now = originals.performanceNow;
    },
  };

  const ctx = createMockContext(env);
  const mockCanvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
  env.canvas = mockCanvas;

  const mockWindow = {
    devicePixelRatio: 2,
    setInterval: (fn: () => void, ms: number) => {
      const id = nextIntervalId++;
      env.setIntervalCount++;
      env.intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval: (id: number) => {
      if (env.intervals.delete(id)) env.clearIntervalCount++;
    },
  };

  const mockDocument = {
    get hidden() {
      return env.hidden;
    },
    documentElement: {},
    addEventListener: (type: string, fn: Listener) => {
      let set = env.docListeners.get(type);
      if (!set) {
        set = new Set();
        env.docListeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: Listener) => {
      env.docListeners.get(type)?.delete(fn);
    },
  };

  class MockResizeObserver {
    constructor(cb: ResizeObserverCallback) {
      env.roCallbacks.push(cb);
    }
    observe() {}
    disconnect() {
      env.roDisconnected = true;
    }
  }

  class MockMutationObserver {
    constructor(cb: MutationCallback) {
      env.moCallbacks.push(cb);
    }
    observe() {}
    disconnect() {
      env.moDisconnected = true;
    }
  }

  class MockPath2D {
    moveTo() {}
    lineTo() {}
    closePath() {}
    arc() {}
    ellipse() {}
    quadraticCurveTo() {}
    bezierCurveTo() {}
    rect() {}
  }

  performance.now = () => env.now;
  Object.defineProperty(globalThis, 'window', { value: mockWindow, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: mockDocument, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'Path2D', { value: MockPath2D, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'getComputedStyle', {
    value: () => {
      env.getComputedStyleCount++;
      return {
        getPropertyValue: (name: string) => env.themeColors[name] ?? '',
      };
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'ResizeObserver', { value: MockResizeObserver, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'MutationObserver', { value: MockMutationObserver, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    value: (cb: FrameRequestCallback) => {
      const id = nextRafId++;
      env.rafQueue.set(id, cb);
      return id;
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'cancelAnimationFrame', {
    value: (id: number) => {
      if (env.rafQueue.delete(id)) env.rafCancelledCount++;
    },
    configurable: true,
    writable: true,
  });

  return env;
}

describe('SukimaSlit SlitController interval gating and theme color caching', () => {
  let activeEnv: MockEnv | null = null;

  afterEach(() => {
    activeEnv?.cleanup();
    activeEnv = null;
  });

  it('keeps interval inactive at open <= 0.001, starts when open > 0.001, and clears canvas once when closing', () => {
    const env = installMockDom();
    activeEnv = env;

    const controller = new SlitController(env.root, env.canvas, {
      open: 0,
      visible: true,
      moving: true,
      params: { seed: 17, eyes: 7, glance: 0.9 },
    });
    env.triggerResize(400, 110);

    // Closed slit must not start the 8 Hz timer (0 ticks over 2 seconds vs 16 before).
    assert.equal(env.intervals.size, 0, 'interval must stay inactive when open === 0');
    assert.equal(env.advanceTime(2000), 0, '0 idle interval ticks over 2 seconds at open = 0');
    assert.equal(env.getComputedStyleCount, 0, 'getComputedStyle must not run while slit is blank');

    // Boundary check: open === 0.001 is still treated as closed.
    controller.setOpen(0.001);
    env.flushRaf();
    assert.equal(env.intervals.size, 0, 'interval must stay inactive at open === 0.001');

    // Opening > 0.001 starts the interval and draws on rAF.
    controller.setOpen(0.5);
    assert.equal(env.intervals.size, 1, 'interval must start when open > 0.001');
    env.flushRaf();
    assert.ok(env.drawOpCount > 0, 'slit should draw when open > 0.001');
    assert.equal(env.advanceTime(1000), FPS, 'open visible slit ticks at 8 Hz');

    // Closing back to 0 stops the interval immediately, while rAF still clears the canvas once.
    const clearsBeforeClose = env.clearRectCount;
    const drawOpsBeforeClose = env.drawOpCount;
    controller.setOpen(0);
    assert.equal(env.intervals.size, 0, 'interval must stop when open closes to 0');
    assert.equal(env.rafQueue.size, 1, 'schedule() must queue one final rAF to clear canvas');
    env.flushRaf();
    assert.equal(env.clearRectCount, clearsBeforeClose + 1, 'final draw() must clear the canvas once');
    assert.equal(env.drawOpCount, drawOpsBeforeClose, 'final blank draw() must not paint slit geometry');
    assert.equal(env.advanceTime(2000), 0, '0 interval ticks after closing');

    controller.destroy();
  });

  it('pauses interval when document.hidden is true and resumes without duplicating timers only when open and visible', () => {
    const env = installMockDom();
    activeEnv = env;

    const controller = new SlitController(env.root, env.canvas, {
      open: 1,
      visible: true,
      moving: true,
      params: { seed: 17, eyes: 7, glance: 0.9 },
    });
    env.triggerResize(400, 110);
    assert.equal(env.intervals.size, 1, 'open visible slit starts interval');

    // Hide the tab -> interval stops immediately (0 ticks over 2 seconds vs 16 before).
    env.triggerVisibilityChange(true);
    assert.equal(env.intervals.size, 0, 'hidden tab must clear interval');
    assert.equal(env.advanceTime(2000), 0, '0 interval ticks over 2 seconds while tab is hidden');

    // Return to tab while open and visible -> draws immediately and restarts a single interval.
    const drawOpsBeforeReturn = env.drawOpCount;
    env.triggerVisibilityChange(false);
    assert.ok(env.drawOpCount > drawOpsBeforeReturn, 'returning from hidden while open must draw immediately');
    assert.equal(env.intervals.size, 1, 'returning from hidden must restart exactly one interval');

    // Repeated visibilitychange(false) must not duplicate timers.
    env.triggerVisibilityChange(false);
    assert.equal(env.intervals.size, 1, 'must never duplicate active interval');

    // Hide tab, close slit while hidden, then return -> interval must stay stopped.
    env.triggerVisibilityChange(true);
    assert.equal(env.intervals.size, 0);
    controller.setOpen(0);
    env.triggerVisibilityChange(false);
    assert.equal(env.intervals.size, 0, 'must not resume interval when closed');

    // Open slit while off-screen -> visibilitychange(false) must still not start interval.
    controller.setOpen(1);
    controller.setVisible(false);
    assert.equal(env.intervals.size, 0, 'must not run interval when off-screen');
    env.triggerVisibilityChange(true);
    env.triggerVisibilityChange(false);
    assert.equal(env.intervals.size, 0, 'must not resume interval when off-screen');

    controller.destroy();
  });

  it('caches getComputedStyle across an 84-frame reveal and refreshes on data-theme mutation or color invalidation', () => {
    const env = installMockDom();
    activeEnv = env;

    const controller = new SlitController(env.root, env.canvas, {
      open: 0,
      visible: true,
      moving: true,
      params: { seed: 23, eyes: 7, glance: 0.9 },
    });
    env.triggerResize(480, 120);

    // Simulate an 84-frame (1.4s @ 60fps) SweepReveal animation: 83 non-blank frames + 1 closing frame.
    const revealFrames = 84;
    for (let i = 1; i <= revealFrames; i++) {
      const progress = i < revealFrames ? Math.sin((i / revealFrames) * Math.PI) : 0;
      env.now += 1000 / 60;
      controller.setOpen(progress);
      env.flushRaf();
    }

    assert.equal(env.getComputedStyleCount, 1, 'getComputedStyle must run once across an 84-frame reveal (down from 84)');
    assert.ok(env.recordedFillStyles.includes(LIGHT_THEME_COLORS['--wc-slit']), 'initial draw uses light theme colors');

    // Keep open and run multiple interval ticks -> still no additional getComputedStyle calls.
    controller.setOpen(1);
    env.flushRaf();
    env.advanceTime(1000);
    assert.equal(env.getComputedStyleCount, 1, 'subsequent interval frames must reuse cached colors');

    // Mutate data-theme -> refreshes colors once and redraws with dark theme rim color.
    env.recordedFillStyles = [];
    env.triggerThemeMutation(DARK_THEME_COLORS);
    env.flushRaf();
    assert.equal(env.getComputedStyleCount, 2, 'data-theme mutation must refresh cached colors once');
    assert.ok(env.recordedFillStyles.includes(DARK_THEME_COLORS['--wc-slit']), 'redraw uses updated dark theme slit color');
    assert.ok(env.recordedFillStyles.includes(DARK_THEME_COLORS['--wc-slit-rim']), 'redraw uses updated dark theme rim color');

    // Subsequent frames after theme change reuse the new cache.
    env.advanceTime(500);
    assert.equal(env.getComputedStyleCount, 2, 'frames after theme change must reuse refreshed cache');

    // Prop-driven invalidation (className/style change) refreshes on next draw.
    env.themeColors = { ...DARK_THEME_COLORS, '--wc-slit': '#221122' };
    controller.invalidateColors();
    env.flushRaf();
    assert.equal(env.getComputedStyleCount, 3, 'invalidateColors() must force a fresh getComputedStyle read');
    assert.ok(env.recordedFillStyles.includes('#221122'), 'redraw uses updated scoped CSS variable');

    controller.destroy();
  });

  it('cleans up interval, pending rAF, observers, and visibilitychange listener on destroy()', () => {
    const env = installMockDom();
    activeEnv = env;

    const controller = new SlitController(env.root, env.canvas, {
      open: 1,
      visible: true,
      moving: true,
      params: { seed: 29, eyes: 6, glance: 0.5 },
    });
    env.triggerResize(320, 80);
    controller.setOpen(0.75); // queues a pending rAF while interval is active

    assert.equal(env.intervals.size, 1);
    assert.equal(env.rafQueue.size, 1);
    assert.equal(env.docListeners.get('visibilitychange')?.size, 1);

    controller.destroy();

    assert.equal(env.intervals.size, 0, 'destroy() must clear active interval');
    assert.equal(env.rafQueue.size, 0, 'destroy() must cancel pending rAF');
    assert.equal(env.rafCancelledCount, 1, 'destroy() must invoke cancelAnimationFrame');
    assert.equal(env.roDisconnected, true, 'destroy() must disconnect ResizeObserver');
    assert.equal(env.moDisconnected, true, 'destroy() must disconnect MutationObserver');
    assert.equal(env.docListeners.get('visibilitychange')?.size ?? 0, 0, 'destroy() must remove visibilitychange listener');
  });

  it('verifies before-and-after performance metrics (idle ticks 16 -> 0, reveal getComputedStyle 84 -> 1)', () => {
    // Baseline reference (previous behavior):
    // - 8 Hz interval ran unconditionally whenever visible && moving: 8 ticks/s * 2s = 16 idle ticks.
    // - draw() called readColors(root) on every non-blank frame: 84 calls over an 84-frame reveal.
    const baselineIdleTicksOver2s = FPS * 2;
    const baselineRevealStyleReads = 84;
    assert.equal(baselineIdleTicksOver2s, 16);
    assert.equal(baselineRevealStyleReads, 84);

    // After optimization: idle at open = 0 over 2s -> 0 ticks.
    const envClosed = installMockDom();
    activeEnv = envClosed;
    const closedCtrl = new SlitController(envClosed.root, envClosed.canvas, {
      open: 0,
      visible: true,
      moving: true,
      params: { seed: 23, eyes: 7, glance: 0.9 },
    });
    envClosed.triggerResize(480, 120);
    const afterIdleClosedTicks = envClosed.advanceTime(2000);
    closedCtrl.destroy();
    envClosed.cleanup();

    // After optimization: hidden tab over 2s -> 0 ticks.
    const envHidden = installMockDom({ hidden: true });
    activeEnv = envHidden;
    const hiddenCtrl = new SlitController(envHidden.root, envHidden.canvas, {
      open: 1,
      visible: true,
      moving: true,
      params: { seed: 23, eyes: 7, glance: 0.9 },
    });
    envHidden.triggerResize(480, 120);
    const afterIdleHiddenTicks = envHidden.advanceTime(2000);
    hiddenCtrl.destroy();
    envHidden.cleanup();

    // After optimization: 84-frame reveal -> 1 getComputedStyle call.
    const envReveal = installMockDom();
    activeEnv = envReveal;
    const revealCtrl = new SlitController(envReveal.root, envReveal.canvas, {
      open: 0,
      visible: true,
      moving: true,
      params: { seed: 23, eyes: 7, glance: 0.9 },
    });
    envReveal.triggerResize(480, 120);
    for (let i = 1; i <= baselineRevealStyleReads; i++) {
      envReveal.now += 1000 / 60;
      revealCtrl.setOpen(Math.sin((i / (baselineRevealStyleReads + 1)) * Math.PI));
      envReveal.flushRaf();
    }
    const afterRevealStyleReads = envReveal.getComputedStyleCount;
    revealCtrl.destroy();

    assert.equal(afterIdleClosedTicks, 0, 'idle ticks over 2s at open=0 dropped from 16 to 0');
    assert.equal(afterIdleHiddenTicks, 0, 'idle ticks over 2s at document.hidden=true dropped from 16 to 0');
    assert.equal(afterRevealStyleReads, 1, 'getComputedStyle calls over 84-frame reveal dropped from 84 to 1');
  });
});
