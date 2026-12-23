import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function walkTsxFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

test("bilingual.tsx exports En and BilingualLabel with lang='en'", () => {
  const src = read("src/components/bilingual.tsx");
  assert.match(src, /export function En\b/, "bilingual.tsx must export En");
  assert.match(
    src,
    /export function BilingualLabel\b/,
    "bilingual.tsx must export BilingualLabel",
  );
  assert.ok(
    src.includes('<span lang="en"'),
    'En must render a <span lang="en"> element',
  );
  assert.ok(
    src.includes("separator ="),
    "BilingualLabel must support a configurable separator",
  );
  assert.ok(
    src.includes('order = "zh-en"') && src.includes('"en-zh"'),
    "BilingualLabel must support both zh-en and en-zh ordering",
  );
});

test("HandTitle supports structured accessibleLabel and omits aria-label when provided", () => {
  const src = read("src/components/sukima/woodcut/HandTitle.tsx");
  assert.match(
    src,
    /accessibleLabel\?:\s*ReactNode/,
    "HandTitleProps must accept optional accessibleLabel?: ReactNode",
  );
  assert.ok(
    src.includes("hasAccessibleLabel ? undefined"),
    "HandTitle must omit aria-label when accessibleLabel is provided",
  );
  assert.ok(
    src.includes('<span className="wc-sr-only">{accessibleLabel}</span>'),
    "HandTitle must render accessibleLabel inside <span className=\"wc-sr-only\">",
  );
});

test("TopicIndexView marks English UI controls and empty-state text with En while keeping tag labels neutral", () => {
  const src = read("src/components/topic-index.tsx");
  assert.ok(
    src.includes('from "@/components/bilingual"'),
    "topic-index.tsx must import En from @/components/bilingual",
  );

  const requiredMarkers = [
    /<En[\s\S]*?>\s*All\s*<\/En>/,
    /<En>\{expanded \? "Less −" : "More \+"\}\<\/En>/,
    /<En>Cross-collection · \{activeTag\.totalCount\}<\/En>/,
    /<En>All tags<\/En>/,
    /<En>No entries tagged<\/En>/,
    /<En>Show all entries<\/En>/,
    /<En>Clear filter<\/En>/,
  ];
  for (const pattern of requiredMarkers) {
    assert.match(
      src,
      pattern,
      `topic-index.tsx is missing expected <En> wrapper matching ${pattern}`,
    );
  }

  assert.doesNotMatch(
    src,
    /<En[^>]*>[^<]*\{tag\.label\}/,
    "topic-index.tsx must not wrap {tag.label} in <En> because tag labels may contain Chinese",
  );
});

test("HomeOcean marks Pause motion with En", () => {
  const src = read("src/components/home-ocean.tsx");
  assert.ok(
    src.includes('from "@/components/bilingual"'),
    "home-ocean.tsx must import En from @/components/bilingual",
  );
  assert.ok(
    src.includes("<En>Pause motion</En>"),
    "home-ocean.tsx must render <En>Pause motion</En>",
  );
});

test("ReadingRail renders Contents / 目录 via BilingualLabel in both mobile drawer and desktop rail", () => {
  const src = read("src/components/reading-rail.tsx");
  assert.ok(
    src.includes('from "@/components/bilingual"'),
    "reading-rail.tsx must import BilingualLabel from @/components/bilingual",
  );
  const matches =
    src.match(
      /<BilingualLabel\s+zh="目录"\s+en="Contents"\s+order="en-zh"\s*\/>/g,
    ) ?? [];
  assert.equal(
    matches.length,
    2,
    `reading-rail.tsx must render <BilingualLabel zh="目录" en="Contents" order="en-zh" /> twice (mobile + desktop), found ${matches.length}`,
  );
  assert.ok(
    !src.includes("Contents / 目录"),
    "reading-rail.tsx must not leave plain unmarked 'Contents / 目录' text",
  );
});

test("AboutPage and BuyPage pass bilingual accessibleLabel to HandTitle", () => {
  const aboutSrc = read("src/components/sukima/pages/AboutPage.tsx");
  assert.ok(
    aboutSrc.includes('from \'@/components/bilingual\'') ||
      aboutSrc.includes('from "@/components/bilingual"'),
    "AboutPage.tsx must import BilingualLabel",
  );
  assert.match(
    aboutSrc,
    /<HandTitle[\s\S]*?accessibleLabel=\{[\s\S]*?en="About the Organizer"[\s\S]*?zh="关于主催"[\s\S]*?\}[\s\S]*?>[\s\S]*?About the Organizer｜关于主催[\s\S]*?<\/HandTitle>/,
    "AboutPage.tsx HandTitle must pass structured bilingual accessibleLabel for About the Organizer｜关于主催",
  );

  const buySrc = read("src/components/sukima/pages/BuyPage.tsx");
  assert.ok(
    buySrc.includes('from \'@/components/bilingual\'') ||
      buySrc.includes('from "@/components/bilingual"'),
    "BuyPage.tsx must import BilingualLabel",
  );
  assert.match(
    buySrc,
    /<HandTitle[\s\S]*?accessibleLabel=\{[\s\S]*?zh="奉纳信仰"[\s\S]*?en="OFFER FAITH"[\s\S]*?\}[\s\S]*?>[\s\S]*?奉纳信仰 \/ OFFER FAITH[\s\S]*?<\/HandTitle>/,
    "BuyPage.tsx HandTitle must pass structured bilingual accessibleLabel for 奉纳信仰 / OFFER FAITH",
  );
});

test("all bilingual HandTitle usages across src/ provide accessibleLabel", () => {
  const files = walkTsxFiles(path.join(ROOT, "src"));
  const handTitleRe = /<HandTitle\b([\s\S]*?)>([\s\S]*?)<\/HandTitle>/g;
  const cjkRe = /[\u4e00-\u9fff]/;
  const englishWordRe = /[A-Za-z]{2,}/;

  let checkedBilingualCount = 0;
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    for (const match of src.matchAll(handTitleRe)) {
      const [, attrs, body] = match;
      // Extract string literals from the HandTitle body to detect bilingual static headings
      const literals = Array.from(
        body.matchAll(/(['"`])((?:\\.|(?!\1)[\s\S])*)\1/g),
        (m) => m[2],
      ).join(" ");
      const plainText = body.includes("{") ? literals : body;
      if (cjkRe.test(plainText) && englishWordRe.test(plainText)) {
        checkedBilingualCount += 1;
        const rel = path.relative(ROOT, file);
        assert.match(
          attrs,
          /\baccessibleLabel\s*=/,
          `Bilingual <HandTitle> in ${rel} ("${plainText.trim()}") must provide accessibleLabel with lang="en" metadata`,
        );
      }
    }
  }

  assert.ok(
    checkedBilingualCount >= 2,
    `Expected at least 2 bilingual HandTitle usages (AboutPage, BuyPage), found ${checkedBilingualCount}`,
  );
});
