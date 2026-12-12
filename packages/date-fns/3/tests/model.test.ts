import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";
import { dateFnsImports } from "../src/index.ts";

test("reads root and function-subpath APIs; skips types and possible shadows", async () => {
  const result = await runWorkflow(new URL("./probe.ts", import.meta.url), { host: "quickjs", target: { "source.ts": `
import { format as pretty, type FormatOptions, isValid } from "date-fns";
import * as df from "date-fns";
import { format as sub } from "date-fns/format";
import { format as shadowed } from "date-fns";
const { format: paint, parseISO } = require("date-fns");
const dated = require("date-fns/format");
pretty(date, "uuuu-MM-dd", { locale });
df.format?.(date, fmt);
sub(date, "HH:mm");
paint(date, "uuuu");
dated.format(date, "dd");
isValid(parseISO(text));
function shadow(shadowed: Function) { shadowed(date, "ignored"); }` } });
  assert.ok(result.ok, result.steps.find((s) => s.error)?.error ?? result.error ?? undefined);
  assert.deepEqual(result.output, {
    bindings: [
      ["date-fns", "format", "pretty", "named"], ["date-fns", "isValid", "isValid", "named"],
      ["date-fns", null, "df", "namespace"], ["date-fns/format", "format", "sub", "named"],
      ["date-fns", "format", "shadowed", "named"],
      ["date-fns", "format", "paint", "require-property"], ["date-fns", "parseISO", "parseISO", "require-property"],
      ["date-fns/format", null, "dated", "require-namespace"],
    ],
    calls: [
      ["format", false, "date", "uuuu-MM-dd", "{ locale }"], ["format", true, "date", null, null],
      ["format", false, "date", "HH:mm", null], ["format", false, "date", "uuuu", null],
      ["format", false, "date", "dd", null],
      ["isValid", false, null, null, null], ["parseISO", false, null, null, null],
    ],
  });
});

test("builds one CJS import, avoiding collisions even in nested scope", () => {
  const df = dateFnsImports("function f(__dfFormat, __formatDate) {}", { form: "cjs", quote: "'" });
  const date = df.invoke("parseISO", `"2000-01-01"`);
  const expr = df.formatOr(date, "uuuu", "Invalid date");
  assert.equal(expr, `((__formatDate2) => __dfIsValid(__formatDate2) ? __dfFormat2(__formatDate2, "uuuu") : "Invalid date")(__dfParseISO("2000-01-01"))`);
  assert.equal(df.statement(), "const { format: __dfFormat2, isValid: __dfIsValid, parseISO: __dfParseISO } = require('date-fns');");
  assert.equal(df.invoke("format", "date", `"uuuu"`), '__dfFormat2(date, "uuuu")');
});
