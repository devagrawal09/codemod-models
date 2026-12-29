// googleFontUrl against the installed Next.js's own URL builder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

import { googleFontUrl } from "../src/google-fonts.ts";
import { VARIABLE_FONT_AXES } from "../src/google-font-data.ts";

const require = createRequire(import.meta.url);
const dist = "next/dist/compiled/@next/font/dist/google";
type Font = { weights: string[]; styles: string[]; axes?: { tag: string; min: number; max: number }[] };
const data = require(`${dist}/font-data.json`) as Record<string, Font>;
const { getFontAxes } = require(`${dist}/get-font-axes.js`);
const { getGoogleFontsUrl } = require(`${dist}/get-google-fonts-url.js`);

test("the stylesheet URL is the one Next.js builds, for every font it knows", () => {
  let compared = 0;
  for (const [family, font] of Object.entries(data)) {
    const variable = font.weights.includes("variable");
    // The installed Next may be older than the data: compare where both describe the same font.
    if (variable && VARIABLE_FONT_AXES[family] !== font.axes!.map((a) => `${a.tag} ${a.min} ${a.max}`).join(",")) continue;
    const fixed = font.weights.filter((w) => w !== "variable");
    const extra = font.axes?.filter((a) => a.tag !== "wght").map((a) => a.tag) ?? [];
    const calls: { weight?: string | string[]; style?: string[]; axes?: string[] }[] = [];
    if (variable) calls.push({});
    if (variable && font.styles.length > 1) calls.push({ style: ["italic", "normal"] });
    if (variable && extra.length) calls.push({ axes: extra, style: font.styles });
    if (fixed.length) calls.push({ weight: [...fixed].reverse(), style: font.styles }, { weight: fixed[0]! });
    for (const options of calls) {
      const weights = options.weight ? [options.weight].flat() : ["variable"];
      const styles = options.style ?? [font.styles.length === 1 ? font.styles[0]! : "normal"];
      const expected = getGoogleFontsUrl(family, getFontAxes(family, weights, styles, options.axes), "swap");
      assert.equal(googleFontUrl(family, options), expected, `${family} ${JSON.stringify(options)}`);
      compared++;
    }
  }
  assert.ok(compared > 2000, String(compared));
});

test("a call with no weight for a font the data doesn't have as variable has no URL", () => {
  assert.equal(googleFontUrl("Not A Font"), null);
  assert.equal(googleFontUrl("Not A Font", { weight: "400" }), "https://fonts.googleapis.com/css2?family=Not+A+Font:wght@400&display=swap");
});
