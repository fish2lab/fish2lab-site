'use client';

import React, { useEffect, useRef, type ReactNode } from 'react';
import { hangAngle } from './draw';
import { motionAllowedNow, useInView } from './hooks';

export interface InkFrameSwingProps {
  swingKey?: string | number;
  className?: string;
  children: ReactNode;
}

/**
 * 仅在 InkFrame 开启 swing 时挂载的轻量客户端包装层：
 * 进入视口（或 swingKey 变化）时按 hangAngle(t) 在挂绳上轻轻晃一下（峰值约 ±1.5°，两秒内停稳）。
 */
export default function InkFrameSwing({ swingKey, className, children }: InkFrameSwingProps): ReactNode {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView || !motionAllowedNow()) return undefined;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const t = (now - t0) / 1000;
      if (t >= 2.4) {
        el.style.transform = '';
        return;
      }
      const deg = (hangAngle(t) * 180) / Math.PI;
      el.style.transform = `rotate(${deg}deg)`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      el.style.transform = '';
    };
  }, [inView, swingKey]);

  return (
    <span ref={ref} className={className}>
      {children}
    </span>
  );
}
