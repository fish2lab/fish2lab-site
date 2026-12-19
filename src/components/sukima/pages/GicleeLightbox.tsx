'use client';

import React, { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import Lightbox, { type LightboxImage } from './Lightbox';

const LightboxContext = createContext<((photo: LightboxImage) => void) | null>(null);

/**
 * 工艺页灯箱状态孤岛：只管理当前放大的图片和 <Lightbox /> 弹窗，
 * 传入的 children（工艺正文、展签卡片、画框等）保持为服务端组件不参与客户端水合。
 */
export function GicleeLightboxProvider({ children }: { children: ReactNode }): ReactNode {
  const [selectedImage, setSelectedImage] = useState<LightboxImage | null>(null);

  const openImage = useCallback((photo: LightboxImage) => {
    setSelectedImage(photo);
  }, []);

  const closeImage = useCallback(() => {
    setSelectedImage(null);
  }, []);

  return (
    <LightboxContext.Provider value={openImage}>
      {children}
      <Lightbox
        image={selectedImage ? { ...selectedImage, alt: 'Full size' } : null}
        label={selectedImage?.alt}
        onClose={closeImage}
      />
    </LightboxContext.Provider>
  );
}

/** 点击查看大图按钮（children 里的 InkFrame / img 仍由服务端渲染）。 */
export function GicleeZoomButton({
  photo,
  className,
  children,
}: {
  photo: LightboxImage;
  className?: string;
  children: ReactNode;
}): ReactNode {
  const openImage = useContext(LightboxContext);
  return (
    <button
      type="button"
      className={className}
      onClick={() => openImage?.(photo)}
      aria-label={`查看大图：${photo.alt}`}
    >
      {children}
    </button>
  );
}
