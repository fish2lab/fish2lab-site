import type { HTMLAttributes, ReactNode } from "react";

export interface EnProps extends Omit<HTMLAttributes<HTMLSpanElement>, "lang"> {
  children: ReactNode;
}

/**
 * Inline primitive marking an English phrase or sentence inside the site's
 * default `zh-CN` document language (WCAG 2.2 SC 3.1.2 / Technique H58).
 */
export function En({ children, ...rest }: EnProps): ReactNode {
  return (
    <span lang="en" {...rest}>
      {children}
    </span>
  );
}

export interface BilingualLabelProps {
  zh: ReactNode;
  en: ReactNode;
  separator?: ReactNode;
  order?: "zh-en" | "en-zh";
  enClassName?: string;
}

/**
 * Renders a paired Chinese / English label while wrapping the English segment
 * in `<En>` (`<span lang="en">`) and leaving the Chinese segment in `zh-CN`.
 */
export function BilingualLabel({
  zh,
  en,
  separator = " / ",
  order = "zh-en",
  enClassName,
}: BilingualLabelProps): ReactNode {
  const enNode = <En className={enClassName}>{en}</En>;
  if (order === "en-zh") {
    return (
      <>
        {enNode}
        {separator}
        {zh}
      </>
    );
  }
  return (
    <>
      {zh}
      {separator}
      {enNode}
    </>
  );
}
