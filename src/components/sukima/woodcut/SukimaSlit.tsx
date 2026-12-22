'use client';

import React, { useEffect, useLayoutEffect, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import clsx from 'clsx';
import { clamp } from './draw';
import { useInView, useMotionAllowed } from './hooks';
import { SlitController } from './slitController';
import { isSubscribableValue, type SubscribableValue } from './tween';
import styles from './SukimaSlit.module.css';

export interface SukimaSlitProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** 张开程度 0..1：0–.3 先划出一道线、两端系上蝴蝶结，.3–1 张开。可以传 SubscribableValue（动画驱动时不触发 React 重渲染）。默认 1 */
  open?: number | SubscribableValue<number>;
  /** 宽，数字是像素，也可以是 CSS 长度；默认 100% */
  width?: number | string;
  /** 高；不给时按 aspect 算 */
  height?: number | string;
  /** 宽高比（不给 height 时用），默认 3.6（片子里缝长 752、宽 220，加上两端蝴蝶结） */
  aspect?: number;
  seed?: number;
  /** 眼睛只数，5–7，默认 7 */
  eyes?: number;
  /** 活着：边缘每秒抖 8 次、眼睛各看各的、偶尔眨眼。只在可见时动；减少动态时静止。默认 true */
  alive?: boolean;
  /** 眼睛平均多少秒换一次方向，默认 .9（片子里是 .28，网页上常驻，放慢） */
  glance?: number;
  /** 给读屏的说明；不给时是纯装饰（aria-hidden） */
  label?: string;
}

const cssLen = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v);

/**
 * 一道隙间（canvas）：黑色透镜形的缝，白色刮痕唇线，两端各一个小蝴蝶结，缝里 5–7 只睁开的眼睛（纸色眼白、暗紫瞳孔）。
 * 画布按 devicePixelRatio（最高 2）缩放，ResizeObserver 跟随容器尺寸；IntersectionObserver 只在可见时动。
 * 颜色从 CSS 变量 --wc-slit* 读，深色模式、黑场里自动描一圈纸色外沿。
 */
export default function SukimaSlit({
  open = 1,
  width = '100%',
  height,
  aspect = 3.6,
  seed = 17,
  eyes = 7,
  alive = true,
  glance = 0.9,
  label,
  className,
  style,
  ...rest
}: SukimaSlitProps): ReactNode {
  const rootRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<SlitController | null>(null);
  const visible = useInView(rootRef, { amount: 0 });
  const allowed = useMotionAllowed();
  const moving = alive && allowed;
  const clampedEyes = clamp(Math.round(eyes), 0, 7);
  const initRef = useRef({
    open: isSubscribableValue(open) ? open.get() : open,
    visible,
    moving,
    params: { seed, eyes: clampedEyes, glance },
  });
  const didMountStyleRef = useRef(false);

  useLayoutEffect(() => {
    initRef.current = {
      open: isSubscribableValue(open) ? open.get() : open,
      visible,
      moving,
      params: { seed, eyes: clampedEyes, glance },
    };
  });

  // 控制器生命周期：ResizeObserver、主题监听、visibilitychange 与 8 Hz 定时
  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return undefined;
    const controller = new SlitController(root, canvas, initRef.current);
    controllerRef.current = controller;
    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, []);

  // 张开程度：数字或 SubscribableValue
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return undefined;
    if (isSubscribableValue(open)) {
      controller.setOpen(open.get());
      return open.subscribe((v) => {
        controller.setOpen(v);
      });
    }
    if (typeof open === 'number') {
      controller.setOpen(open);
    }
    return undefined;
  }, [open]);

  // 视口可见性
  useEffect(() => {
    controllerRef.current?.setVisible(visible);
  }, [visible]);

  // 能不能动（alive && reduced-motion）
  useEffect(() => {
    controllerRef.current?.setMoving(moving);
  }, [moving]);

  // 参数变了就重画
  useEffect(() => {
    controllerRef.current?.setParams({ seed, eyes: clampedEyes, glance });
  }, [seed, clampedEyes, glance]);

  // className 或 style 变化可能覆盖局部 --wc-slit* 变量，清掉颜色缓存
  useEffect(() => {
    if (!didMountStyleRef.current) {
      didMountStyleRef.current = true;
      return;
    }
    controllerRef.current?.invalidateColors();
  }, [className, style]);

  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  const box: CSSProperties = {
    width: cssLen(width),
    height: cssLen(height),
    aspectRatio: height === undefined ? String(aspect) : undefined,
    ...style,
  };
  return (
    <span ref={rootRef} {...a11y} {...rest} className={clsx(styles.slit, className)} style={box}>
      <canvas ref={canvasRef} className={styles.canvas} />
    </span>
  );
}
