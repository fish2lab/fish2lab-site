import {
  createHighlighter,
  type BundledHighlighterOptions,
  type BundledLanguage,
  type BundledTheme,
  type Highlighter,
  type ThemeRegistrationRaw,
} from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

/**
 * Warm editorial syntax palette aligned with `public/giscus-editorial.css`
 * and `DESIGN.md`:
 *   paper    #faf8f4
 *   surface  #f5f3ee
 *   ink      #26231f
 *   ink-soft #5a544c
 *   comment  #696259
 *   keyword  #b71c1c
 *   string   #3d5a45
 *   constant #8c2d19
 *   entity   #6b3a5b
 *   variable #8a4b08
 */
export const EDITORIAL_SYNTAX_PALETTE = {
  paper: "#faf8f4",
  surface: "#f5f3ee",
  ink: "#26231f",
  inkSoft: "#5a544c",
  comment: "#696259",
  keyword: "#b71c1c",
  string: "#3d5a45",
  stringRegexp: "#2f5d3a",
  constant: "#8c2d19",
  entity: "#6b3a5b",
  entityTag: "#2f5d3a",
  variable: "#8a4b08",
  deleted: "#8c1818",
  inserted: "#275333",
  changed: "#7c4d0f",
} as const;

const EDITORIAL_TOKEN_COLORS: NonNullable<ThemeRegistrationRaw["settings"]> = [
  {
    settings: {
      background: EDITORIAL_SYNTAX_PALETTE.surface,
      foreground: EDITORIAL_SYNTAX_PALETTE.ink,
    },
  },
  {
    scope: ["comment", "punctuation.definition.comment", "string.comment"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.comment,
      fontStyle: "italic",
    },
  },
  {
    scope: [
      "keyword",
      "keyword.control",
      "keyword.operator.new",
      "keyword.operator.expression",
      "keyword.operator.logical",
      "storage",
      "storage.type",
      "storage.modifier",
      "support.type.primitive",
      "variable.language.this",
      "variable.language.super",
    ],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.keyword,
    },
  },
  {
    scope: ["storage.modifier.import", "storage.modifier.package"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.ink,
    },
  },
  {
    scope: [
      "entity.name.function",
      "meta.function-call entity.name.function",
      "support.function",
      "entity.name.class",
      "entity.name.type",
      "entity.other.inherited-class",
      "support.class",
      "support.type",
    ],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.entity,
    },
  },
  {
    scope: ["entity.name.tag", "support.class.component"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.entityTag,
    },
  },
  {
    scope: [
      "string",
      "string.quoted",
      "string.template",
      "punctuation.definition.string",
      "punctuation.definition.string.begin",
      "punctuation.definition.string.end",
    ],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.string,
    },
  },
  {
    scope: ["string.regexp", "constant.regexp"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.stringRegexp,
    },
  },
  {
    scope: [
      "constant",
      "constant.numeric",
      "constant.language",
      "constant.character",
      "constant.other",
      "support.constant",
    ],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.constant,
    },
  },
  {
    scope: [
      "variable",
      "variable.other",
      "variable.parameter",
      "variable.other.property",
      "variable.other.object.property",
      "meta.object-literal.key",
      "support.type.property-name",
      "entity.other.attribute-name",
    ],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.variable,
    },
  },
  {
    scope: [
      "punctuation",
      "meta.brace",
      "keyword.operator",
      "punctuation.separator",
      "punctuation.terminator",
    ],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.inkSoft,
    },
  },
  {
    scope: [
      "punctuation.definition.template-expression.begin",
      "punctuation.definition.template-expression.end",
    ],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.keyword,
    },
  },
  {
    scope: ["markup.heading", "entity.name.section"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.ink,
      fontStyle: "bold",
    },
  },
  {
    scope: ["markup.italic"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.ink,
      fontStyle: "italic",
    },
  },
  {
    scope: ["markup.bold"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.ink,
      fontStyle: "bold",
    },
  },
  {
    scope: ["markup.deleted", "meta.diff.header.from-file"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.deleted,
    },
  },
  {
    scope: ["markup.inserted", "meta.diff.header.to-file"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.inserted,
    },
  },
  {
    scope: ["markup.changed"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.changed,
    },
  },
  {
    scope: ["meta.diff.range"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.entity,
    },
  },
  {
    scope: ["invalid", "invalid.illegal"],
    settings: {
      foreground: EDITORIAL_SYNTAX_PALETTE.keyword,
      fontStyle: "underline",
    },
  },
];

export const EDITORIAL_SHIKI_THEME: ThemeRegistrationRaw = {
  name: "fish2lab-editorial",
  type: "light",
  bg: EDITORIAL_SYNTAX_PALETTE.surface,
  fg: EDITORIAL_SYNTAX_PALETTE.ink,
  colors: {
    "editor.background": EDITORIAL_SYNTAX_PALETTE.surface,
    "editor.foreground": EDITORIAL_SYNTAX_PALETTE.ink,
  },
  settings: EDITORIAL_TOKEN_COLORS,
  tokenColors: EDITORIAL_TOKEN_COLORS,
};

/**
 * Uses Shiki's pure-JS regex engine so Cloudflare Workers builds via
 * `@opennextjs/cloudflare` do not pull in Oniguruma WASM assets.
 */
export function getEditorialHighlighter(
  options: BundledHighlighterOptions<BundledLanguage, BundledTheme>,
): Promise<Highlighter> {
  return createHighlighter({
    ...options,
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  });
}
