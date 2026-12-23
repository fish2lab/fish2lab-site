import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { OceanEngine, resolvePrimaryWebfont } from "./engine";

type Listener = (event: unknown) => void;

interface MockEnv {
  hidden: boolean;
  reducedMotion: boolean;
  now: number;
  rafQueue: Map<number, FrameRequestCallback>;
  rafScheduledCount: number;
  rafCancelledCount: number;
  ioCallbacks: IntersectionObserverCallback[];
  ioObserved: Element[];
  ioDisconnected: boolean;
  roDisconnected: boolean;
  docListeners: Map<string, Set<Listener>>;
  winListeners: Map<string, Set<Listener>>;
  docElListeners: Map<string, Set<Listener>>;
  mqlListeners: Map<string, Set<Listener>>;
  canvas: HTMLCanvasElement;
  triggerVisibilityChange: (hidden: boolean) => void;
  triggerIntersection: (entries: Array<{ target: Element; isIntersecting: boolean }>) => void;
  stepRaf: (advanceMs: number) => boolean;
  cleanup: () => void;
}

function createMockElement(rect: Partial<DOMRect> = {}): Element {
  const fullRect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    bottom: 900,
    right: 1440,
    width: 1440,
    height: 900,
    toJSON: () => ({}),
    ...rect,
  } as DOMRect;
  return {
    getBoundingClientRect: () => fullRect,
  } as unknown as Element;
}

function createMockContext(): CanvasRenderingContext2D {
  const noop = () => {};
  return {
    setTransform: noop,
    drawImage: noop,
    fillRect: noop,
    fillText: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "center",
    textBaseline: "middle",
  } as unknown as CanvasRenderingContext2D;
}

function installMockDom(
  opts: {
    hidden?: boolean;
    reducedMotion?: boolean;
    targets?: Element[];
    fontFamily?: string;
    fonts?: { load: (font: string) => Promise<unknown[]> } | null;
  } = {},
): MockEnv {
  const originals = {
    window: globalThis.window,
    document: globalThis.document,
    getComputedStyle: globalThis.getComputedStyle,
    ResizeObserver: globalThis.ResizeObserver,
    IntersectionObserver: globalThis.IntersectionObserver,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    performanceNow: performance.now,
  };

  let nextRafId = 1;
  const env: MockEnv = {
    hidden: opts.hidden ?? false,
    reducedMotion: opts.reducedMotion ?? false,
    now: 1000,
    rafQueue: new Map(),
    rafScheduledCount: 0,
    rafCancelledCount: 0,
    ioCallbacks: [],
    ioObserved: [],
    ioDisconnected: false,
    roDisconnected: false,
    docListeners: new Map(),
    winListeners: new Map(),
    docElListeners: new Map(),
    mqlListeners: new Map(),
    canvas: null as unknown as HTMLCanvasElement,
    triggerVisibilityChange(hidden: boolean) {
      env.hidden = hidden;
      for (const fn of env.docListeners.get("visibilitychange") ?? []) fn({});
    },
    triggerIntersection(entries) {
      const fullEntries = entries.map((e) => e as unknown as IntersectionObserverEntry);
      for (const cb of env.ioCallbacks) {
        cb(fullEntries, {} as IntersectionObserver);
      }
    },
    stepRaf(advanceMs: number) {
      env.now += advanceMs;
      const first = env.rafQueue.entries().next();
      if (first.done) return false;
      const [id, cb] = first.value;
      env.rafQueue.delete(id);
      cb(env.now);
      return true;
    },
    cleanup() {
      Object.defineProperty(globalThis, "window", { value: originals.window, configurable: true, writable: true });
      Object.defineProperty(globalThis, "document", { value: originals.document, configurable: true, writable: true });
      Object.defineProperty(globalThis, "getComputedStyle", { value: originals.getComputedStyle, configurable: true, writable: true });
      Object.defineProperty(globalThis, "ResizeObserver", { value: originals.ResizeObserver, configurable: true, writable: true });
      Object.defineProperty(globalThis, "IntersectionObserver", { value: originals.IntersectionObserver, configurable: true, writable: true });
      Object.defineProperty(globalThis, "requestAnimationFrame", { value: originals.requestAnimationFrame, configurable: true, writable: true });
      Object.defineProperty(globalThis, "cancelAnimationFrame", { value: originals.cancelAnimationFrame, configurable: true, writable: true });
      performance.now = originals.performanceNow;
    },
  };

  const add = (map: Map<string, Set<Listener>>, type: string, fn: Listener) => {
    let set = map.get(type);
    if (!set) {
      set = new Set();
      map.set(type, set);
    }
    set.add(fn);
  };
  const remove = (map: Map<string, Set<Listener>>, type: string, fn: Listener) => {
    map.get(type)?.delete(fn);
  };

  const mockCanvas = {
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: 900,
      right: 1440,
      width: 1440,
      height: 900,
      toJSON: () => ({}),
    }),
    getContext: () => createMockContext(),
  } as unknown as HTMLCanvasElement;
  env.canvas = mockCanvas;

  const mockMql = {
    get matches() {
      return env.reducedMotion;
    },
    addEventListener: (type: string, fn: Listener) => add(env.mqlListeners, type, fn),
    removeEventListener: (type: string, fn: Listener) => remove(env.mqlListeners, type, fn),
  };

  const mockWindow = {
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 2,
    matchMedia: () => mockMql,
    addEventListener: (type: string, fn: Listener) => add(env.winListeners, type, fn),
    removeEventListener: (type: string, fn: Listener) => remove(env.winListeners, type, fn),
  };

  const mockDocument = {
    get hidden() {
      return env.hidden;
    },
    documentElement: {
      clientWidth: 1440,
      clientHeight: 900,
      addEventListener: (type: string, fn: Listener) => add(env.docElListeners, type, fn),
      removeEventListener: (type: string, fn: Listener) => remove(env.docElListeners, type, fn),
    },
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => createMockContext(),
    }),
    querySelectorAll: () => opts.targets ?? [],
    addEventListener: (type: string, fn: Listener) => add(env.docListeners, type, fn),
    removeEventListener: (type: string, fn: Listener) => remove(env.docListeners, type, fn),
    fonts:
      opts.fonts === null
        ? undefined
        : (opts.fonts ?? {
            load: () => Promise.resolve([]),
          }),
  };

  class MockResizeObserver {
    observe() {}
    disconnect() {
      env.roDisconnected = true;
    }
  }

  class MockIntersectionObserver {
    constructor(cb: IntersectionObserverCallback) {
      env.ioCallbacks.push(cb);
    }
    observe(target: Element) {
      env.ioObserved.push(target);
    }
    disconnect() {
      env.ioDisconnected = true;
    }
  }

  performance.now = () => env.now;
  Object.defineProperty(globalThis, "window", { value: mockWindow, configurable: true, writable: true });
  Object.defineProperty(globalThis, "document", { value: mockDocument, configurable: true, writable: true });
  Object.defineProperty(globalThis, "getComputedStyle", {
    value: () => ({ backgroundColor: "rgb(254, 254, 254)", fontFamily: opts.fontFamily ?? "monospace" }),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "ResizeObserver", { value: MockResizeObserver, configurable: true, writable: true });
  Object.defineProperty(globalThis, "IntersectionObserver", { value: MockIntersectionObserver, configurable: true, writable: true });
  Object.defineProperty(globalThis, "requestAnimationFrame", {
    value: (cb: FrameRequestCallback) => {
      const id = nextRafId++;
      env.rafScheduledCount++;
      env.rafQueue.set(id, cb);
      return id;
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "cancelAnimationFrame", {
    value: (id: number) => {
      if (env.rafQueue.delete(id)) env.rafCancelledCount++;
    },
    configurable: true,
    writable: true,
  });

  return env;
}

describe("OceanEngine pausing and occlusion regression tests", () => {
  let activeEnv: MockEnv | null = null;

  afterEach(() => {
    activeEnv?.cleanup();
    activeEnv = null;
  });

  it("keeps manual pause independent of tab visibility", () => {
    const env = installMockDom();
    activeEnv = env;
    const engine = new OceanEngine(env.canvas, undefined, "light", { paused: true });
    env.triggerVisibilityChange(true);
    env.triggerVisibilityChange(false);
    assert.equal(env.rafQueue.size, 0);
    engine.setPaused(false);
    assert.equal(env.rafQueue.size, 1);
    engine.setPaused(true);
    assert.equal(env.rafQueue.size, 0);
    engine.destroy();
  });

  it("pauses rAF when document becomes hidden and resumes smoothly without catch-up burst", () => {
    const env = installMockDom();
    activeEnv = env;
    const engine = new OceanEngine(env.canvas, undefined, "light");

    assert.equal(env.rafQueue.size, 1, "engine should schedule initial rAF when visible");
    assert.equal(env.stepRaf(16.7), true);
    assert.equal(env.rafQueue.size, 1, "frame callback should reschedule next rAF");

    // Hide the browser tab.
    const scheduledBeforeHide = env.rafScheduledCount;
    env.triggerVisibilityChange(true);
    assert.equal(env.rafQueue.size, 0, "hidden tab must cancel pending rAF");
    assert.equal(env.rafScheduledCount, scheduledBeforeHide, "hidden tab must not schedule new rAF");

    // Simulate 5 seconds passing while tab is hidden.
    env.now += 5000;
    assert.equal(env.stepRaf(16.7), false, "no rAF callback should run while hidden");

    // Return to tab and verify smooth single-step resume.
    const world = (engine as unknown as { world: { time: number } }).world;
    const timeBeforeResume = world.time;
    env.triggerVisibilityChange(false);
    assert.equal(env.rafQueue.size, 1, "returning to tab should reschedule rAF");
    assert.equal(env.stepRaf(16.7), true);
    const deltaWorldTime = world.time - timeBeforeResume;
    assert.ok(deltaWorldTime <= 1 / 60 + 1e-6, `expected <= 1 step on resume, got ${deltaWorldTime}s`);

    engine.destroy();
  });

  it("pauses when all transparent visibilityTargets leave the viewport and resumes when any enters", () => {
    const hero = createMockElement({ top: 0, bottom: 900 });
    const about = createMockElement({ top: 1500, bottom: 2200 });
    const env = installMockDom({ targets: [hero, about] });
    activeEnv = env;
    const engine = new OceanEngine(env.canvas, undefined, "light", {
      visibilityTargets: "[data-ocean-visible]",
    });

    assert.deepEqual(env.ioObserved, [hero, about], "should observe transparent sections, not fixed canvas");
    assert.equal(env.rafQueue.size, 1, "hero is visible so rAF should run");

    // Scroll into opaque band: hero leaves viewport while about is still off-screen.
    env.triggerIntersection([{ target: hero, isIntersecting: false }]);
    assert.equal(env.rafQueue.size, 0, "fully occluded viewport must pause rAF");

    // Pointer events while occluded should be ignored.
    const world = (engine as unknown as { world: { pointer: { active: boolean }; events: unknown[] } }).world;
    for (const fn of env.winListeners.get("pointermove") ?? []) {
      fn({ clientX: 200, clientY: 200, pointerType: "mouse" });
    }
    for (const fn of env.winListeners.get("pointerdown") ?? []) {
      fn({ clientX: 200, clientY: 200, pointerType: "mouse" });
    }
    assert.equal(world.pointer.active, false, "pointermove must be skipped while paused");
    assert.equal(world.events.length, 0, "pointerdown splash must be skipped while paused");

    // Scroll further down so the lower transparent about section enters the viewport.
    env.triggerIntersection([{ target: about, isIntersecting: true }]);
    assert.equal(env.rafQueue.size, 1, "re-entering a transparent section must resume rAF immediately");

    engine.destroy();
  });

  it("cleans up all listeners and observers on destroy()", () => {
    const env = installMockDom();
    activeEnv = env;
    const engine = new OceanEngine(env.canvas, undefined, "light");

    assert.equal(env.docListeners.get("visibilitychange")?.size, 1);
    engine.destroy();

    assert.equal(env.rafQueue.size, 0);
    assert.equal(env.ioDisconnected, true);
    assert.equal(env.roDisconnected, true);
    assert.equal(env.docListeners.get("visibilitychange")?.size ?? 0, 0);
    assert.equal(env.winListeners.get("pointermove")?.size ?? 0, 0);
    assert.equal(env.winListeners.get("pointerdown")?.size ?? 0, 0);
    assert.equal(env.winListeners.get("blur")?.size ?? 0, 0);
    assert.equal(env.docElListeners.get("pointerleave")?.size ?? 0, 0);
    assert.equal(env.mqlListeners.get("change")?.size ?? 0, 0);
  });
});

describe("OceanEngine font loading guard", () => {
  let activeEnv: MockEnv | null = null;

  afterEach(() => {
    activeEnv?.cleanup();
    activeEnv = null;
  });

  it("extracts the primary webfont while skipping synthetic Fallback and generic families", () => {
    assert.equal(
      resolvePrimaryWebfont('"Geist Mono", "Geist Mono Fallback", monospace'),
      '"Geist Mono"',
    );
    assert.equal(
      resolvePrimaryWebfont("'Geist Mono', 'Geist Mono Fallback'"),
      '"Geist Mono"',
    );
    assert.equal(
      resolvePrimaryWebfont("Geist Mono, monospace"),
      '"Geist Mono"',
    );
    assert.equal(
      resolvePrimaryWebfont('"__Geist_Mono_Fallback_abc123", "Geist Mono", monospace'),
      '"Geist Mono"',
    );
    assert.equal(resolvePrimaryWebfont('"Geist Mono Fallback", monospace'), null);
    assert.equal(resolvePrimaryWebfont("ui-monospace, monospace"), null);
    assert.equal(resolvePrimaryWebfont(""), null);
  });

  it("loads only the primary webfont and ignores synthetic Fallback entries", () => {
    const loadCalls: string[] = [];
    const env = installMockDom({
      fontFamily: '"Geist Mono", "Geist Mono Fallback", monospace',
      fonts: {
        load: (font: string) => {
          loadCalls.push(font);
          return Promise.resolve([]);
        },
      },
    });
    activeEnv = env;

    const engine = new OceanEngine(env.canvas, undefined, "light");
    assert.deepEqual(loadCalls, ['600 16px "Geist Mono"']);
    engine.destroy();
  });

  it("skips document.fonts.load when only generic/fallback fonts exist or document.fonts is unavailable", () => {
    const loadCalls: string[] = [];
    const envGeneric = installMockDom({
      fontFamily: '"Geist Mono Fallback", ui-monospace, monospace',
      fonts: {
        load: (font: string) => {
          loadCalls.push(font);
          return Promise.resolve([]);
        },
      },
    });
    activeEnv = envGeneric;

    const engineGeneric = new OceanEngine(envGeneric.canvas, undefined, "light");
    assert.deepEqual(loadCalls, []);
    engineGeneric.destroy();
    envGeneric.cleanup();

    const envNoFonts = installMockDom({
      fontFamily: '"Geist Mono", "Geist Mono Fallback"',
      fonts: null,
    });
    activeEnv = envNoFonts;

    const engineNoFonts = new OceanEngine(envNoFonts.canvas, undefined, "light");
    assert.equal(envNoFonts.rafQueue.size, 1);
    engineNoFonts.destroy();
  });

  it("catches rejected document.fonts.load promises without emitting unhandledRejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);

    try {
      const env = installMockDom({
        fontFamily: '"Geist Mono", "Geist Mono Fallback"',
        fonts: {
          load: () => Promise.reject(new Error("A network error occurred.")),
        },
      });
      activeEnv = env;

      const engine = new OceanEngine(env.canvas, undefined, "light");
      await new Promise((resolve) => setTimeout(resolve, 25));
      assert.deepEqual(unhandled, []);
      engine.destroy();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
