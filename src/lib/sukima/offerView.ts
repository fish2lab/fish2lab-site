/**
 * 作品详情页和购买页在客户端需要的纯类型与视图计算函数。
 *
 * 与 src/lib/sukima/offers.ts 中的完整作品文案分离，避免客户端 bundle 带入未使用的作品介绍数据。
 * 本文件不 import 任何东西、只写可擦除的 TS（不用 enum、namespace），Node 可以直接执行。
 */

// ===================== 类型 =====================

export interface OfferImage {
  src: string;
  alt: string;
  width: number;
  height: number;
}

/** 一段富文本里的一小段：纯文字、加粗、链接、换行 */
export type Inline =
  | string
  | { strong: string }
  | { link: string; href: string; external?: boolean; strong?: boolean }
  | { br: true };

export type Rich = readonly Inline[];

export interface TextSection {
  /** 页面原有的小标题（照原文显示） */
  heading?: string;
  /** 改版新加的小标题（界面文字，页面里走 translate） */
  headingKey?: 'material' | 'artist';
  paragraphs: readonly Rich[];
}

export interface OfferSpec {
  id: string;
  /** 价格单左边的名字 */
  name: string;
  /** 名字后面括注的小字（尺寸、画框） */
  spec?: string;
  /** 价格（元）；002 两款同价 */
  price: number;
  /** 价格后面的小字（002 八寸套装「(2张)」） */
  priceNote?: string;
  /** 数字版：购买按钮直接去数字作品页，不开确认票据 */
  digital?: boolean;
  /** 套装：两款各一张（002） */
  set?: boolean;
  recommended?: boolean;
  /** 小标签（满印无裁、Recommended……） */
  tag?: string;
  /** 行下的说明 */
  description?: string;
  /** 行下「{type} · 画面: {imageSize} · {note}」的三段 */
  type?: string;
  imageSize?: string;
  note?: string;
}

/** 确认票据的一行：固定文字，或从当前规格 / 款式取 */
export type TicketRow =
  | { label: string; value: string }
  | { label: string; from: 'variant' | 'name' | 'size' | 'note' };

export interface VariantInfo {
  /** 'Variant A' */
  label: string;
  /** 'The Weight of Knowledge' */
  name: string;
  image: Omit<OfferImage, 'alt'>;
}

/** 002 的两款异画（2026-10 起：原 B 款为 A，原裸足版为 B） */
export interface VariantSet {
  title: string;
  /** 款式选择上方的提示 */
  hint: Rich;
  defaultVariant: 'A' | 'B';
  a: VariantInfo;
  b: VariantInfo;
  codes: { a: string; b: string; set: string; digital: string };
  /** 套装、数字版时图注里的名字 */
  both: string;
  setNotice: string;
  digitalNotice: string;
}

export interface ArtworkOffer {
  kind: 'print';
  /** galleryData 里的 id */
  id: '001' | '002' | '003' | '004' | '005';
  seo: { title: string; description: string };
  /** 原来 h1 的两行 */
  heading: { en: string; zh: string };
  badge?: string;
  metaLines: readonly string[];
  /** 页面原来那张东方版大图（002 按款式换，见 variants） */
  image?: OfferImage;
  /** 图注；002 里 {variant} 换成当前款式名 */
  caption: string;
  /** 展签里的介绍文字 */
  intro?: Rich;
  sections: readonly TextSection[];
  specTitle: string;
  costNote?: readonly string[];
  specs: readonly OfferSpec[];
  defaultSpec: string;
  /** 价格后面的小字（001「(Donation)」） */
  priceSuffix?: string;
  purchase: {
    /** {price} 换成当前价格 */
    label: string;
    notice: string;
    digitalLabel?: string;
    digitalNotice?: string;
    digitalHref?: string;
  };
  ticket: readonly TicketRow[];
  /**
   * 购买链接 /sukima/buy/?product=…&variant=…&spec=…&price=…。
   * 旧页面有的参数没做 encodeURIComponent（如 product=Portrait of the Gap Sage），照旧保留，链接逐字不变。
   */
  buy: { product: string; encodeProduct: boolean; variant?: string; encodeVariant: boolean };
  variants?: VariantSet;
}

export interface DigitalOffer {
  kind: 'digital';
  id: '001' | '002' | '003' | '004' | '005';
  seo: { title: string; description: string };
  title: string;
  subtitle: string;
  previews: readonly { image: OfferImage; label: string }[];
  downloadTitle: string;
  downloads: readonly { href: string; label: string; size: string }[];
  letter: { title: string; paragraphs: readonly Rich[]; signature: string };
  payment: {
    heading: string;
    price: number;
    note: string;
    qr: readonly { image: OfferImage; label: string }[];
    free: Rich;
  };
}

// ===================== 共用文案 =====================

export const TICKET_TITLE = '确认选购信息';
export const TICKET_CONFIRM = '前往购买页面 / Proceed to Buy';

// ===================== 由数据算出页面上显示的东西 =====================

/** 当前选择：规格、款式（002） */
export interface Selection {
  specId: string;
  variant: 'A' | 'B';
}

export interface PriceRowView {
  id: string;
  /** 完整名字（含括注），给 title 属性和读屏 */
  label: string;
  name: string;
  spec?: string;
  price: string;
  tags: string[];
  details: string[];
  recommended: boolean;
  selected: boolean;
}

export interface VariantOptionView {
  code: 'A' | 'B';
  label: string;
  name: string;
  image: OfferImage;
  /** 套装、数字版时两款都算选中 */
  selected: boolean;
}

export interface VariantView {
  options: VariantOptionView[];
  /** 套装、数字版：两款都包含，不能单选 */
  locked: boolean;
  notices: string[];
  code: string;
}

export interface TicketView {
  title: string;
  rows: [string, string][];
  price: string;
  confirm: string;
  href: string;
}

export interface OfferView {
  spec: OfferSpec;
  price: number;
  /** '¥ 68.00' */
  priceText: string;
  /** '(Donation)'、'(2张)' */
  priceNote?: string;
  /** 当前规格的完整名字（展签底部） */
  specLabel: string;
  rows: PriceRowView[];
  button: string;
  notice: string;
  /** 数字版：按钮直接去这里 */
  digitalHref?: string;
  /** 实体版：确认票据 */
  ticket?: TicketView;
  caption: string;
  /** 画框里的东方版 */
  image: OfferImage;
  variant?: VariantView;
}

/** 带小数的价格原样，整数补 .00（旧页面的写法） */
export const money = (p: number): string => (Number.isInteger(p) ? `${p}.00` : String(p));

export const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

/** 名字 + 括注（旧页面购买链接 spec 参数的写法） */
export const specLabel = (s: OfferSpec): string => (s.spec ? `${s.name} (${s.spec})` : s.name);

export function initialSelection(offer: ArtworkOffer): Selection {
  return { specId: offer.defaultSpec, variant: offer.variants?.defaultVariant ?? 'A' };
}

export function findSpec(offer: ArtworkOffer, id: string): OfferSpec {
  return offer.specs.find((s) => s.id === id) ?? offer.specs[0];
}

export function viewOffer(offer: ArtworkOffer, sel: Selection): OfferView {
  const spec = findSpec(offer, sel.specId);
  const vs = offer.variants;
  const variant = vs ? sel.variant : 'A';
  const price = spec.price;
  const locked = !!(spec.digital || spec.set);

  let code = offer.buy.variant ?? '';
  let captionName = '';
  let image = offer.image;
  let variantView: VariantView | undefined;
  if (vs) {
    code = locked ? (spec.digital ? vs.codes.digital : vs.codes.set) : variant === 'A' ? vs.codes.a : vs.codes.b;
    captionName = locked ? vs.both : variant === 'A' ? vs.a.name : vs.b.name;
    const options: VariantOptionView[] = [
      { code: 'A', label: vs.a.label, name: vs.a.name, image: { ...vs.a.image, alt: vs.a.name }, selected: variant === 'A' || locked },
      { code: 'B', label: vs.b.label, name: vs.b.name, image: { ...vs.b.image, alt: vs.b.name }, selected: variant === 'B' || locked },
    ];
    image = options[variant === 'A' ? 0 : 1].image;
    variantView = {
      options,
      locked,
      notices: spec.digital ? [vs.digitalNotice] : spec.set ? [vs.setNotice] : [],
      code,
    };
  }
  if (!image) throw new Error(`artwork ${offer.id}: no image`);

  const rows: PriceRowView[] = offer.specs.map((s) => ({
    id: s.id,
    label: specLabel(s),
    name: s.name,
    spec: s.spec || undefined,
    price: `¥ ${s.price}`,
    tags: s.tag ? [s.tag] : [],
    details: [
      ...(s.type ? [`${s.type} · ${s.imageSize && s.imageSize !== 'Unknown' ? `画面: ${s.imageSize} · ` : ''}${s.note ?? ''}`] : []),
      ...(s.description ? [s.description] : []),
    ],
    recommended: !!s.recommended,
    selected: s.id === spec.id,
  }));

  const p = offer.purchase;
  const digital = !!spec.digital && !!p.digitalHref;
  const b = offer.buy;
  const ticket: TicketView | undefined = digital
    ? undefined
    : {
        title: TICKET_TITLE,
        rows: offer.ticket.map((r): [string, string] => [
          r.label,
          'value' in r
            ? r.value
            : r.from === 'variant'
              ? code
              : r.from === 'name'
                ? spec.name
                : r.from === 'size'
                  ? spec.spec || spec.imageSize || ''
                  : (spec.note ?? ''),
        ]),
        price: `¥ ${money(price)}`,
        confirm: TICKET_CONFIRM,
        href:
          `/sukima/buy/?product=${b.encodeProduct ? encodeURIComponent(b.product) : b.product}` +
          `&variant=${b.encodeVariant ? encodeURIComponent(code) : code}` +
          `&spec=${encodeURIComponent(specLabel(spec))}&price=${price}`,
      };

  return {
    spec,
    price,
    priceText: `¥ ${money(price)}`,
    priceNote: offer.priceSuffix ?? spec.priceNote,
    specLabel: specLabel(spec),
    rows,
    button: digital ? (p.digitalLabel ?? p.label) : fill(p.label, { price }),
    notice: digital ? (p.digitalNotice ?? p.notice) : p.notice,
    digitalHref: digital ? p.digitalHref : undefined,
    ticket,
    caption: fill(offer.caption, { variant: captionName }),
    image,
    variant: variantView,
  };
}

export interface BuyPrefill {
  product: string;
  variant: string;
  spec: string;
  price: number;
}

export interface BuyPrefillEntry {
  product: string;
  variants: readonly string[];
  spec: string;
  price: number;
}

export function resolveBuyPrefillFromEntries(
  entries: readonly BuyPrefillEntry[],
  params: {
    product: string | null;
    variant: string | null;
    spec: string | null;
  },
): BuyPrefill | null {
  const { product, variant, spec } = params;
  if (!product || !variant || !spec) return null;

  for (const entry of entries) {
    if (entry.product !== product || entry.spec !== spec) continue;
    const matchedVariant = entry.variants.find((code) => code === variant);
    if (!matchedVariant) continue;
    return {
      product: entry.product,
      variant: matchedVariant,
      spec: entry.spec,
      price: entry.price,
    };
  }

  return null;
}
