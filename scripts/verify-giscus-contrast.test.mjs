import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();
const CSS_PATH = path.join(ROOT, "public/giscus-editorial.css");
const MIN_NON_TEXT_CONTRAST = 3.0;

const PAPER = "#faf8f4";
const SURFACE = "#f5f3ee";
const HOVER_BG = "#ede8df";
const ACTIVE_BG = "#e5dfd3";
const DECORATIVE_RULE = "#ddd6ca";

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function normalizeSelector(selector) {
  return selector.trim().replace(/\s+/g, " ");
}

/**
 * Parses top-level CSS rule blocks into a Map<selector, Map<property, value>>.
 * Later declarations for the same selector/property overwrite earlier ones.
 */
function parseCssRules(css) {
  const cleaned = stripComments(css);
  const rules = new Map();
  const blockRe = /([^{}]+)\{([^{}]*)\}/g;

  for (const match of cleaned.matchAll(blockRe)) {
    const rawSelectors = match[1].trim();
    const rawBody = match[2];
    if (!rawSelectors || rawSelectors.startsWith("@")) continue;

    const declarations = [];
    for (const rawDecl of rawBody.split(";")) {
      const colonIdx = rawDecl.indexOf(":");
      if (colonIdx === -1) continue;
      const prop = rawDecl.slice(0, colonIdx).trim().toLowerCase();
      const val = rawDecl.slice(colonIdx + 1).trim();
      if (prop && val) {
        declarations.push([prop, val]);
      }
    }

    for (const rawSel of rawSelectors.split(",")) {
      const sel = normalizeSelector(rawSel);
      if (!sel) continue;
      if (!rules.has(sel)) {
        rules.set(sel, new Map());
      }
      const declMap = rules.get(sel);
      for (const [prop, val] of declarations) {
        declMap.set(prop, val);
      }
    }
  }

  return rules;
}

function extractCustomProperties(mainDecls) {
  const vars = new Map();
  for (const [prop, val] of mainDecls.entries()) {
    if (prop.startsWith("--")) {
      vars.set(prop, val);
    }
  }
  return vars;
}

function resolveValue(value, vars, seen = new Set()) {
  if (!value) return value;
  return value.replace(/var\(\s*(--[a-z0-9-]+)\s*(?:,\s*([^)]+))?\)/gi, (_, name, fallback) => {
    const key = name.toLowerCase();
    if (seen.has(key)) {
      throw new Error(`Circular CSS variable reference detected: ${key}`);
    }
    if (vars.has(key)) {
      const nextSeen = new Set(seen);
      nextSeen.add(key);
      return resolveValue(vars.get(key), vars, nextSeen);
    }
    if (fallback !== undefined) {
      return resolveValue(fallback.trim(), vars, seen);
    }
    throw new Error(`Unresolved CSS custom property: ${key}`);
  });
}

function extractHexColor(cssValue, vars) {
  const resolved = resolveValue(cssValue, vars);
  const match = resolved.match(/#([0-9a-f]{3}|[0-9a-f]{6})\b/i);
  assert.ok(match, `Expected a hex color in "${cssValue}" (resolved: "${resolved}")`);
  let hex = match[1].toLowerCase();
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((ch) => ch + ch)
      .join("");
  }
  return `#${hex}`;
}

function hexToRgb(hex) {
  const clean = hex.replace(/^#/, "");
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function assertMeetsContrast(label, colorHex, backgrounds, minRatio = MIN_NON_TEXT_CONTRAST) {
  for (const bg of backgrounds) {
    const ratio = contrastRatio(colorHex, bg);
    assert.ok(
      ratio >= minRatio,
      `${label} (${colorHex}) against ${bg} has contrast ${ratio.toFixed(2)}:1, expected >= ${minRatio.toFixed(1)}:1`,
    );
  }
}

const cssSource = fs.readFileSync(CSS_PATH, "utf8");
const rules = parseCssRules(cssSource);
const mainDecls = rules.get("main");
assert.ok(mainDecls, "Expected a top-level `main` rule block in public/giscus-editorial.css");
const vars = extractCustomProperties(mainDecls);

test("dedicated --editorial-control-border token meets WCAG 2.2 SC 1.4.11 across surfaces", () => {
  const rawToken = vars.get("--editorial-control-border");
  assert.ok(rawToken, "Expected --editorial-control-border to be defined in main");

  const resolved = extractHexColor(rawToken, vars);
  assertMeetsContrast("--editorial-control-border", resolved, [
    PAPER,
    SURFACE,
    HOVER_BG,
    ACTIVE_BG,
  ]);
});

test("interactive border and button CSS custom properties meet >= 3.0:1 contrast on paper and surface", () => {
  const tokenChecks = [
    "--color-btn-border",
    "--color-btn-hover-border",
    "--color-btn-active-border",
    "--color-segmented-control-button-selected-border",
    "--color-btn-primary-bg",
    "--color-btn-primary-border",
    "--color-btn-primary-hover-bg",
    "--color-btn-primary-disabled-bg",
  ];

  for (const token of tokenChecks) {
    const raw = vars.get(token);
    assert.ok(raw, `Expected ${token} to be defined in main`);
    const hex = extractHexColor(raw, vars);
    assertMeetsContrast(token, hex, [PAPER, SURFACE]);
  }
});

test("resting interactive control rules use >= 3.0:1 border contrast on paper and surface", () => {
  const restingRules = [
    ["main .gsc-comment-box-tabs", "border-bottom-color"],
    ['main .gsc-comment-box-tabs button[aria-selected="true"]', "border-color"],
    ["main .gsc-comment-box-tabs button.color-bg-primary", "border-color"],
    ["main .gsc-comment-box-textarea", "border-color"],
    ["main .gsc-social-reaction-summary-item", "border-color"],
    ["main .gsc-direct-reaction-button", "border-color"],
    ["main .gsc-upvote-button", "border-color"],
    ["main .gsc-reactions-button", "border-color"],
    ["main .gsc-pagination-button", "border-color"],
    ["main .form-control", "border-color"],
    ["main .btn", "border-color"],
    ["main .btn-primary", "border-color"],
  ];

  for (const [selector, prop] of restingRules) {
    const decls = rules.get(normalizeSelector(selector));
    assert.ok(decls, `Expected rule for selector "${selector}"`);
    const rawVal = decls.get(prop);
    assert.ok(rawVal, `Expected "${prop}" declaration on "${selector}"`);
    const hex = extractHexColor(rawVal, vars);
    assertMeetsContrast(`${selector} (${prop})`, hex, [PAPER, SURFACE]);
  }
});

test("reacted pill borders and focus indicators preserve >= 3.0:1 crimson contrast", () => {
  const stateRules = [
    ["main :focus-visible", "outline"],
    ["main .gsc-comment-box-textarea:focus", "border-color"],
    ["main .gsc-social-reaction-summary-item.has-reacted", "border-color"],
    ["main .gsc-direct-reaction-button.has-reacted", "border-color"],
    ["main .gsc-upvote-button.has-reacted", "border-color"],
  ];

  for (const [selector, prop] of stateRules) {
    const decls = rules.get(normalizeSelector(selector));
    assert.ok(decls, `Expected rule for selector "${selector}"`);
    const rawVal = decls.get(prop);
    assert.ok(rawVal, `Expected "${prop}" declaration on "${selector}"`);
    const hex = extractHexColor(rawVal, vars);
    assertMeetsContrast(`${selector} (${prop})`, hex, [PAPER, SURFACE]);
  }
});

test("decorative dividers and non-interactive surfaces retain the #ddd6ca hairline rule", () => {
  assert.equal(extractHexColor(vars.get("--color-border-default"), vars), DECORATIVE_RULE);
  assert.equal(extractHexColor(vars.get("--color-border-muted"), vars), DECORATIVE_RULE);

  const decorativeRules = [
    ["main .gsc-comment", "border-color"],
    ["main .gsc-comment-box", "border-color"],
    ["main .gsc-replies", "border-top-color"],
    ["main .gsc-comment-header", "border-color"],
    ["main .gsc-comment-footer", "border-color"],
    ["main .markdown-body blockquote", "border-left"],
    ["main .markdown-body pre", "border"],
  ];

  for (const [selector, prop] of decorativeRules) {
    const decls = rules.get(normalizeSelector(selector));
    assert.ok(decls, `Expected decorative rule for selector "${selector}"`);
    const rawVal = decls.get(prop);
    assert.ok(rawVal, `Expected "${prop}" declaration on "${selector}"`);
    assert.equal(
      extractHexColor(rawVal, vars),
      DECORATIVE_RULE,
      `Expected decorative border ${selector} (${prop}) to remain ${DECORATIVE_RULE}`,
    );
  }
});
