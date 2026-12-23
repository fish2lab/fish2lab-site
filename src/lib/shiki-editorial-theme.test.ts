import assert from "node:assert/strict";
import test from "node:test";

import rehypePrettyCode from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import remarkCjkFriendly from "remark-cjk-friendly";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";

import rehypeCjkSpacing from "./cjk-spacing";
import { tableOfContents } from "./reading";
import rehypeCjkQuotes from "./rehype-cjk-quotes";
import {
  EDITORIAL_SHIKI_THEME,
  EDITORIAL_SYNTAX_PALETTE,
  getEditorialHighlighter,
} from "./shiki-editorial-theme";

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

function collectElements(node: HastNode, predicate: (n: HastNode) => boolean, out: HastNode[] = []): HastNode[] {
  if (predicate(node)) out.push(node);
  for (const child of node.children ?? []) {
    collectElements(child, predicate, out);
  }
  return out;
}

function textOf(node: HastNode): string {
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

test("editorial Shiki theme maps warm palette from giscus-editorial.css", () => {
  assert.equal(EDITORIAL_SHIKI_THEME.bg, "#f5f3ee");
  assert.equal(EDITORIAL_SHIKI_THEME.fg, "#26231f");
  assert.equal(EDITORIAL_SYNTAX_PALETTE.comment, "#696259");
  assert.equal(EDITORIAL_SYNTAX_PALETTE.keyword, "#b71c1c");
  assert.equal(EDITORIAL_SYNTAX_PALETTE.string, "#3d5a45");
  assert.equal(EDITORIAL_SYNTAX_PALETTE.constant, "#8c2d19");
  assert.equal(EDITORIAL_SYNTAX_PALETTE.entity, "#6b3a5b");
  assert.equal(EDITORIAL_SYNTAX_PALETTE.variable, "#8a4b08");
});

test("pure-JS Shiki highlighter produces editorial token colors for TypeScript, JSON, and bash", async () => {
  const highlighter = await getEditorialHighlighter({
    themes: [EDITORIAL_SHIKI_THEME],
    langs: ["typescript", "json", "bash"],
  });

  const tsHtml = highlighter.codeToHtml(
    `// L1 cache\nexport async function mountWorktree(branch: string) {\n  const n = 42;\n  return "./AGENTS.md";\n}`,
    { lang: "typescript", theme: "fish2lab-editorial" },
  );
  assert.match(tsHtml, /color:#696259/i, "comment color");
  assert.match(tsHtml, /color:#b71c1c/i, "keyword color");
  assert.match(tsHtml, /color:#6b3a5b/i, "function entity color");
  assert.match(tsHtml, /color:#8c2d19/i, "numeric constant color");
  assert.match(tsHtml, /color:#3d5a45/i, "string color");

  const jsonHtml = highlighter.codeToHtml(`{"enabled": true, "limit": 4096}`, {
    lang: "json",
    theme: "fish2lab-editorial",
  });
  assert.match(jsonHtml, /color:#8a4b08/i, "JSON property color");
  assert.match(jsonHtml, /color:#8c2d19/i, "JSON boolean/number color");

  const bashHtml = highlighter.codeToHtml(`# run build\nnpm run build && echo "ok"`, {
    lang: "bash",
    theme: "fish2lab-editorial",
  });
  assert.match(bashHtml, /color:#696259/i, "shell comment color");
  assert.match(bashHtml, /color:#3d5a45/i, "shell string color");

  highlighter.dispose();
});

test("rehype pipeline preserves rehype-slug heading IDs, highlights labeled fences, and leaves unlabeled fences and inline code clean", async () => {
  const source = [
    "## AGENTS.md 是一级缓存",
    "",
    "在 `AGENTS.md` 里写规则。",
    "",
    "```typescript",
    'const policy = await readAgentsMd("./AGENTS.md");',
    "```",
    "",
    "```",
    "plain measurement readout: 42ms",
    "```",
    "",
    "### 子章节“引号”测试",
    "",
    "#### 四级标题",
  ].join("\n");

  const toc = tableOfContents(source);
  assert.equal(toc.length, 2);

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkCjkFriendly)
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypePrettyCode, {
      theme: EDITORIAL_SHIKI_THEME,
      keepBackground: false,
      bypassInlineCode: true,
      grid: false,
      getHighlighter: getEditorialHighlighter,
    })
    .use(rehypeCjkSpacing)
    .use(rehypeCjkQuotes);

  const mdast = processor.parse(source);
  const hast = (await processor.run(mdast)) as unknown as HastNode;

  // Heading IDs match tableOfContents exactly
  const headings = collectElements(
    hast,
    (n) => n.tagName === "h2" || n.tagName === "h3" || n.tagName === "h4",
  );
  const headingIds = headings.map((h) => h.properties?.id);
  for (const item of toc) {
    assert.ok(
      headingIds.includes(item.id),
      `Expected heading id="${item.id}" in HAST (${JSON.stringify(headingIds)})`,
    );
  }
  assert.ok(headingIds.includes("四级标题"), "h4 receives rehype-slug id");

  // Labeled code block has data-language="typescript" and warm syntax colors
  const pres = collectElements(hast, (n) => n.tagName === "pre");
  assert.equal(pres.length, 2);
  const [labeledPre, unlabeledPre] = pres;
  assert.equal(labeledPre.properties?.["dataLanguage"] ?? labeledPre.properties?.["data-language"], "typescript");

  const coloredSpans = collectElements(
    labeledPre,
    (n) => n.tagName === "span" && typeof n.properties?.style === "string" && n.properties.style.includes("color:"),
  );
  assert.ok(coloredSpans.length >= 3, "labeled code block has colored syntax spans");
  const styles = coloredSpans.map((s) => String(s.properties?.style)).join(" ");
  assert.match(styles, /#b71c1c/i, "keyword span color");
  assert.match(styles, /#3d5a45/i, "string span color");

  // Unlabeled code block has no data-language attribute and keeps plain text
  assert.equal(unlabeledPre.properties?.["dataLanguage"] ?? unlabeledPre.properties?.["data-language"], undefined);
  assert.equal(textOf(unlabeledPre).trim(), "plain measurement readout: 42ms");

  // Inline code is untouched by rehype-pretty-code
  const paragraphs = collectElements(hast, (n) => n.tagName === "p");
  const inlineCodes = collectElements(paragraphs[0], (n) => n.tagName === "code");
  assert.equal(inlineCodes.length, 1);
  assert.equal(textOf(inlineCodes[0]), "AGENTS.md");
  assert.equal(inlineCodes[0].properties?.["dataLanguage"] ?? inlineCodes[0].properties?.["data-language"], undefined);
});
