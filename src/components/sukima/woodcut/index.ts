/**
 * 木刻画风组件（东方部分，无 framer-motion 依赖）。用法见同目录 README.md。
 * 依赖 framer-motion 的 SukimaSlit / SweepReveal 在 ./motion 导出。
 */
export { default as InkFrame, type InkFrameProps } from './InkFrame';
export { default as LabelCard, type LabelCardProps } from './LabelCard';
export { default as HandTitle, type HandTitleProps, type HandTitleTag } from './HandTitle';
export { default as Caption, type CaptionProps } from './Caption';
export { default as InkButton, type InkButtonProps, type InkButtonLinkProps, type InkButtonButtonProps } from './InkButton';
export { default as InkRule, type InkRuleProps } from './InkRule';
export { default as PaperSection, type PaperSectionProps, type Tone } from './PaperSection';
export { default as Seal, type SealProps } from './Seal';
export { default as RoughBorder, type RoughBorderProps, type RoughSides } from './RoughBorder';
export { default as SukimaScope } from './SukimaScope';
export { useInView, useMotionAllowed, useJitterTick, useReveal, motionAllowedNow, type InViewOptions, type RevealState } from './hooks';
export { K, SWEEP_TIMING } from './draw';
