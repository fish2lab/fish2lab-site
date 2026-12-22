import { clamp, lerp, type Ease } from './draw';

export interface SubscribableValue<T = number> {
  get(): T;
  subscribe(listener: (value: T) => void): () => void;
}

export interface MutableValue<T = number> extends SubscribableValue<T> {
  set(value: T): void;
}

export interface TweenControls {
  stop(): void;
}

export type EaseSpec = Ease | 'linear';

export interface TweenOptions {
  /** Duration in seconds. */
  duration: number;
  /** Easing function (single value, or one per segment for keyframes). Defaults to linear. */
  ease?: EaseSpec | readonly EaseSpec[];
  /** Normalized keyframe timestamps in [0, 1] matching the keyframes array length. */
  times?: readonly number[];
}

const LINEAR: Ease = (t) => t;

function resolveEase(spec: EaseSpec | undefined): Ease {
  if (!spec || spec === 'linear') return LINEAR;
  return spec;
}

export function isSubscribableValue(v: unknown): v is SubscribableValue<number> {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as SubscribableValue<number>).get === 'function' &&
    typeof (v as SubscribableValue<number>).subscribe === 'function'
  );
}

/**
 * Lightweight subscribable value that updates listeners without triggering React re-renders.
 */
export function createValue<T = number>(initial: T): MutableValue<T> {
  let current = initial;
  const listeners = new Set<(value: T) => void>();

  return {
    get() {
      return current;
    },
    set(next: T) {
      if (Object.is(current, next)) return;
      current = next;
      for (const listener of listeners) {
        listener(next);
      }
    },
    subscribe(listener: (value: T) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * Derives a read-only subscribable value from a source value.
 */
export function deriveValue<T, U>(source: SubscribableValue<T>, map: (value: T) => U): SubscribableValue<U> {
  return {
    get() {
      return map(source.get());
    },
    subscribe(listener: (value: U) => void) {
      let last = map(source.get());
      return source.subscribe((v) => {
        const next = map(v);
        if (Object.is(last, next)) return;
        last = next;
        listener(next);
      });
    },
  };
}

function sampleKeyframes(
  keyframes: readonly number[],
  times: readonly number[],
  eases: readonly Ease[],
  p: number,
): number {
  const lastIdx = keyframes.length - 1;
  if (p <= times[0]) return keyframes[0];
  if (p >= times[lastIdx]) return keyframes[lastIdx];

  for (let i = 0; i < lastIdx; i++) {
    const t0 = times[i];
    const t1 = times[i + 1];
    if (p <= t1) {
      const span = t1 - t0;
      const local = span > 0 ? clamp((p - t0) / span, 0, 1) : 1;
      return lerp(keyframes[i], keyframes[i + 1], eases[i](local));
    }
  }
  return keyframes[lastIdx];
}

/**
 * Animates a MutableValue<number> using requestAnimationFrame.
 * Supports either a single target number (from current value) or a keyframe array.
 */
export function tweenValue(
  value: MutableValue<number>,
  target: number | readonly number[],
  options: TweenOptions,
): TweenControls {
  const keyframes: readonly number[] = typeof target === 'number' ? [value.get(), target] : target;
  if (keyframes.length === 0) return { stop() {} };
  if (keyframes.length === 1 || options.duration <= 0) {
    value.set(keyframes[keyframes.length - 1]);
    return { stop() {} };
  }

  const segCount = keyframes.length - 1;
  const times: readonly number[] =
    options.times && options.times.length === keyframes.length
      ? options.times
      : keyframes.map((_, i) => i / segCount);

  const easeInput = options.ease;
  const eases: Ease[] = Array.from({ length: segCount }, (_, i) =>
    resolveEase(Array.isArray(easeInput) ? easeInput[i] : (easeInput as EaseSpec | undefined)),
  );

  let stopped = false;
  let rafId = 0;
  const startTime = performance.now();
  const duration = options.duration;

  value.set(keyframes[0]);

  const step = (now: number) => {
    if (stopped) return;
    const elapsed = Math.max(0, (now - startTime) / 1000);
    const p = clamp(elapsed / duration, 0, 1);
    value.set(sampleKeyframes(keyframes, times, eases, p));
    if (!stopped && p < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      rafId = 0;
    }
  };

  rafId = requestAnimationFrame(step);

  return {
    stop() {
      stopped = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
  };
}
