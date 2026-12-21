import assert from "node:assert/strict";
import { test } from "node:test";
import { Minimatch } from "minimatch";
import { gitignoreGlob } from "../src/gitignore-glob.ts";

// gitignoreGlob replaces minimatch in runtime-ignore.ts (see its header). It must match as
// minimatch does with the options runtime-ignore.ts used.
const OPTIONS = { dot: true, nonegate: true, nocomment: true, nobrace: true, noext: true, platform: "linux" } as const;

const PATTERN_TOKENS = [
  "a", "b", "ab", ".", "..", "*", "**", "?", "/", "/", "[ab]", "[!a]", "[^b]", "[a-c]", "[c-a]", "[]a]", "[!]", "[", "]",
  "\\*", "\\", "\\a", "-", ".env", "x.js", "[[:alpha:]]", "[[:digit:]]", "[a-]", "[-a]", "[\\]]", "é", "A", "1", "**/", "/**",
  "!", "#", "{a,b}", "+(a)", "@(b)", " ", "[a-c-e]", "[[:upper:]]", "[[:punct:]]", "[[:graph:]]", "[[:print:]]", "[\\-]",
  "[]-]", "[!]-]", "[é-ü]", "[[:bogus:]]", "[a[:digit:]b]", "[a-[:digit:]]", "[!-a]", "[^]]",
];
const PATH_TOKENS = [
  "a", "b", "ab", "abc", ".", "..", ".a", ".env", "x.js", "c", "-", "]", "[", "*", "?", "é", "A", "1", "!", "#", "{a,b}",
  "+(a)", " ", "ba", "a.b", "\\", "B", "Z", "0", "ü", "_", "~", ";",
];

test("gitignoreGlob matches as minimatch does, over generated patterns and paths", () => {
  let seed = 2026;
  const random = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  let matched = 0;
  let compared = 0;
  const differences: string[] = [];
  for (let k = 0; k < 6000; k++) {
    let glob = "";
    for (let i = 1 + Math.floor(random() * 5); i > 0; i--) glob += pick(PATTERN_TOKENS);
    // runtime-ignore.ts strips one leading and one trailing slash; these never reach the matcher.
    glob = glob.replace(/^\/+/, "").replace(/\/+$/, "");
    if (!glob) continue;
    const expected = new Minimatch(glob, OPTIONS);
    const actual = gitignoreGlob(glob);
    for (let j = 0; j < 12; j++) {
      let path: string;
      if (j % 2) {
        // A path built from the pattern, so that a good share of the cases match.
        path = glob.split("/").map(portion => portion === "**"
          ? Array.from({ length: Math.floor(random() * 3) }, () => pick(PATH_TOKENS)).join("/")
          : portion.replace(/\*+/g, () => random() < 0.5 ? "" : pick(PATH_TOKENS))
            .replace(/\?/g, () => pick(["a", "b", ".", "x", "-"]))
            .replace(/\[[^\]]*\]/g, () => pick(["a", "b", "c", "]", "!", "1", "é", "~", "B"]))
            .replace(/\\/g, () => random() < 0.5 ? "" : "\\"))
          .filter(Boolean).join("/") || "a";
      } else {
        path = Array.from({ length: 1 + Math.floor(random() * 4) }, () => pick(PATH_TOKENS) + (random() < 0.3 ? pick(PATH_TOKENS) : "")).join("/");
      }
      const want = expected.match(path);
      compared++;
      if (want) matched++;
      if (actual(path) !== want && differences.length < 10) differences.push(`${JSON.stringify(glob)} on ${JSON.stringify(path)}: minimatch ${want}`);
    }
  }
  assert.deepEqual(differences, []);
  assert.ok(matched > compared / 10, `only ${matched} of ${compared} cases matched`);
});

test("gitignoreGlob on the .gitignore shapes runtime-ignore.ts builds", () => {
  const cases: [string, string, boolean][] = [
    ["**/node_modules", "node_modules", true],
    ["**/node_modules", "packages/a/node_modules", true],
    ["**/.next", "apps/web/.next", true],
    ["**/*.log", "logs/a.log", true],
    ["**/*.log", "a.logx", false],
    ["app/.well-known/workflow", "app/.well-known/workflow", true],
    ["build/**", "build", false],
    ["build/**", "build/x/y.js", true],
    ["a/**/b", "a/b", true],
    ["a/**/b", "a/x/y/b", true],
    ["**/[Bb]uild", "x/Build", true],
    ["**/\\#notes", "#notes", true],
  ];
  for (const [glob, path, want] of cases) {
    assert.equal(gitignoreGlob(glob)(path), want, `${glob} on ${path}`);
    assert.equal(new Minimatch(glob, OPTIONS).match(path), want, `minimatch: ${glob} on ${path}`);
  }
});
