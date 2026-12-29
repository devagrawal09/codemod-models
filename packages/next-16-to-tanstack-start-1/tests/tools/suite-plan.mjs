import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const tools = fileURLToPath(new URL(".", import.meta.url));
export const pkg = fileURLToPath(new URL("../../", import.meta.url));
export const root = fileURLToPath(new URL("../../../../", import.meta.url));
export const excluded = "registry-bundle.test.ts";
export const fontKeys = ["CHROME", "FONT_PREFIX_TTF", "FONT_PREFIX_POSTSCRIPT", "FONT_BODY_TTF", "FONT_BODY_POSTSCRIPT"];
export const optKeys = ["NEXT_TO_START_HTTP", "NEXT_TO_START_REAL", "NEXT_TO_START_VITEST", "NEXT_START_STOCK", "NEXT_START_INTL_TARBALL"];

export function inventory() {
  const rows = readFileSync(join(tools, "suite-cases.tsv"), "utf8").trimEnd().split("\n").slice(1);
  return rows.map((row) => {
    const [file, opt, time, name, ...rest] = row.split("\t");
    assert.ok(file && file !== excluded && name && !rest.length && Number.isFinite(Number(time)), `bad suite inventory row: ${row}`);
    assert.ok(!opt || optKeys.includes(opt) || opt === "font-browser", `unknown opt-in ${opt}`);
    return { file, opt, sec: Number(time), name };
  });
}

const ep = "tests/tools/";
const quote = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const queryNavigationRequired = true;

// A filtered worker still runs whole test bodies. Repeated names must be in the
// same shard: Node's name filter cannot distinguish the two registrations.
function shards(cases, targetSeconds) {
  const count = Math.ceil(cases.reduce((n, test) => n + test.sec, 0) / targetSeconds);
  if (count <= 1) return [cases];
  const groups = new Map();
  for (const test of cases) {
    if (!groups.has(test.name)) groups.set(test.name, { tests: [], sec: 0 });
    const group = groups.get(test.name);
    group.tests.push(test);
    group.sec += test.sec;
  }
  const bins = Array.from({ length: Math.min(count, groups.size) }, () => ({ tests: [], sec: 0 }));
  for (const group of [...groups.values()].sort((a, b) => b.sec - a.sec)) {
    const bin = bins.reduce((a, b) => b.sec < a.sec ? b : a);
    bin.tests.push(...group.tests);
    bin.sec += group.sec;
  }
  return bins.filter((bin) => bin.tests.length).map((bin) => bin.tests);
}

export function makePlan({ full, fontReady, selected: selection, oneCase, timings = {} }) {
  const cases = inventory();
  const childRows = readFileSync(join(tools, "suite-children.tsv"), "utf8").trimEnd().split("\n").slice(1)
    .map((row) => row.split("\t"));
  const files = new Set(cases.filter((c) => c.file.endsWith(".test.ts")).map((c) => c.file));
  assert.deepEqual([...files].sort(), readdirSync(join(pkg, "tests")).filter((f) => f.endsWith(".test.ts") && f !== excluded).sort(),
    "suite-cases.tsv must cover every test entrypoint except the forbidden registry check");
  const jobs = [];
  const add = (id, args, options = {}) => jobs.push({ id, args, sec: 2, cpu: 1, ram: 1, disk: 0.5, ...options });
  const heavy = { cpu: 4, ram: 5, disk: 5 };
  const setup = `${ep}suite-fixtures.mjs`;
  if (full) {
    add("browser-setup", [setup, "browser"], { sec: 15, disk: 1 });
    add("intl-tarball", [setup, "intl-tarball"], { sec: 3 });
  }
  const skipped = [{ id: `tests/${excluded}`, reason: "excluded by policy; registry checks are not run" }];
  const test = (id, file, expected, options = {}) => {
    const all = cases.filter((c) => c.file === file);
    const names = expected.map((c) => c.name);
    const filter = all.length === expected.length ? [] : [`--test-name-pattern=^(?:${[...new Set(names)].map(quote).join("|")})$`];
    const env = options.env ?? {};
    const requiredChildren = childRows.filter(([entry, parent]) => entry === file &&
      names.some((name) => name === parent || parent.startsWith(`${name}.`))).map(([, parent, name]) => `${parent}\t${name}`);
    add(id, ["--test", "--test-concurrency=1", "--test-forbid-only", `--test-reporter=./${ep}suite-reporter.mjs`,
      `--test-reporter-destination=%EVENTS%`, "--test-reporter=tap", "--test-reporter-destination=stdout", ...filter, `tests/${file}`], {
      sec: expected.reduce((total, c) => total + c.sec, 0) + 1, expected: names, entry: `tests/${file}`, requiredChildren,
      ...options, env,
    });
  };
  for (const file of files) {
    const base = file.replace(/\.test\.ts$/, "");
    if ((oneCase && oneCase.file !== file) || (selection?.files && !selection.files.includes(`tests/${file}`))) {
      skipped.push({ id: `tests/${file}`, reason: "outside the requested local selection (not a merge gate)" });
      continue;
    }
    const selected = cases.filter((c) => c.file === file && !c.opt && (!oneCase || c.name === oneCase.name));
    const special = cases.filter((c) => c.file === file && c.opt);
    const sensitive = /^(click-navigation|dev-map|history-observers|refresh-cache|streaming)$/.test(base);
    if (selected.length) {
      const batches = ["app", "shapes", "manifest", "ignore-files", "fonts", "finalize-shell"].includes(base) ? shards(selected, 50) : [selected];
      for (const [index, batch] of batches.entries()) {
        const suffix = batches.length === 1 ? "" : `-part-${String(index + 1).padStart(2, "0")}`;
        test(`test-${base}${suffix}`, file, batch, {
          ...(base === "installed-proofs" ? heavy : {}),
          sensitive, captures: true,
        });
      }
    }
    for (const [index, c] of special.entries()) {
      const optional = c.opt !== "font-browser";
      if ((optional && !full) || (!optional && !full && !fontReady)) {
        skipped.push({ id: `${file} / ${c.name}`, reason: optional ? `opt-in ${c.opt}; use --full` : "Chromium and local font paths not configured; use --full" });
        continue;
      }
      assert.equal(cases.filter((x) => x.file === file && x.name === c.name).length, 1, `ambiguous optional case: ${c.name}`);
      const browser = !optional || ["built-apps", "missing-document"].includes(base);
      const sensitive = /cold|vite dev|dev SSR|public assets use the Next proxy before static serving/i.test(c.name);
      test(`test-${base}-${String(index + 1).padStart(2, "0")}`, file, [c], {
        ...heavy, captures: true,
        // These stock controls exercise the original Next toolchain's package
        // bootstrap; in CI Next reports missing types instead of doing it.
        nextBootstrap: ["dev-public-status", "workspace-export-arrays"].includes(base),
        sensitive,
        quietProbes: sensitive && (base === "dev-public-status" || base === "built-apps"),
        needs: full ? [
          ...(browser ? ["browser-setup"] : []),
          ...(c.opt === "NEXT_START_INTL_TARBALL" ? ["intl-tarball"] : []),
        ] : [],
        browser: full && browser,
        env: optional ? { [c.opt]: c.opt === "NEXT_START_INTL_TARBALL" ? "%STATE%/intl/next-intl-4.3.12.tgz" : "1" } : {},
      });
    }
  }
  add("embed", [`${ep}embed-stand-ins.mjs`, "--check"]);
  add("inventory", [`${ep}suite-inventory.mjs`], { sec: 8 });
  add("typecheck", [join(root, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"], { sec: 20, ram: 3 });
  add("lint-seed", [`${ep}lint-generated.mjs`, "--capture", "%STATE%/generated"]);
  add("lint-generated", [`${ep}lint-generated.mjs`, "--from", "%STATE%/generated"], {
    sec: 45, cpu: 2, ram: 6, needs: ["lint-seed", ...jobs.filter((j) => j.captures).map((j) => j.id)],
    // Check surviving output even after a test fails.
    allowFailedPrerequisites: true,
  });

  if (full) {
    function extra(id, args, sec, options = {}) {
      add(id, [`${ep}${args[0]}.mjs`, ...args.slice(1)], {
        ...heavy, sec, ...options,
        needs: options.browser ? ["browser-setup"] : [],
      });
    }
    const browser = { browser: true };
    const quietBrowser = { browser: true, sensitive: true, quietProbes: true };
    const quiet = { sensitive: true, quietProbes: true };
    extra("connection", ["connection-parity"], 56, browser);
    for (const mode of ["next", "start", "next-dev", "dev"]) {
      const report = { ...quietBrowser, env: { HISTORY_PARITY_REPORT: "%EVIDENCE%/history.txt" } };
      extra(`history-${mode}`, ["history-parity", mode], mode === "dev" ? 195 : 52, report);
      if (mode !== "next-dev") extra(`history-${mode}-mounted`, ["history-parity", mode, "--base-path"], mode === "dev" ? 150 : 42, report);
    }
    extra("combined-types", ["combined-typecheck"], 26);
    extra("nonce", ["proxy-nonce"], 60, { ...browser, sensitive: true });
    extra("proxy-public-mount", ["proxy-public-mount"], 48, browser);
    extra("canonical", ["canonical-headers"], 49);
    extra("pages-api", ["suite-fixtures", "pages-api"], 47, { sensitive: true });
    extra("stand-ins-browser", ["stand-in-runtime", "--browser"], 196, { ...quietBrowser, env: { STAND_IN_EVIDENCE: "%EVIDENCE%" } });
    extra("scoped-wrapped", ["scoped-garden-parity", "--wrapped"], 92, browser);
    extra("google-fonts-browser", ["google-font-browser"], 60, browser);
    for (const side of ["next", "start"]) {
      extra(`metadata-segments-${side}`, ["fixture-parity", "metadata-segments", side], 45);
      extra(`action-refresh-${side}`, ["action-refresh", side], 35, quietBrowser);
      extra(`optimistic-refresh-${side}`, ["optimistic-refresh", side], 43, { ...quietBrowser, env: { NEXT_TO_START_FORMAT: "none" } });
      extra(`deferred-redirect-${side}`, ["deferred-redirect", side], 37, browser);
      extra(`form-actions-${side}`, ["form-actions", pkg, side, "%EVIDENCE%/forms.json"], 55, browser);
      extra(`check-pages-${side}`, ["suite-fixtures", "check-pages", side], 44);
    }
    extra("plugin-headers", ["plugin-route-headers", "--dev"], 146, quiet);
    extra("action-isolation", ["action-isolation"], 82, browser);
    extra("scoped", ["scoped-garden-parity"], 80, browser);
    // The browser run uses the plain HTTP fixture's manifest, and runs the
    // entire same HTTP matrix before probing those builds in Chromium.
    extra("streaming-http-and-browser", ["streaming-parity", "--browser", "--external-browser"], 174, quietBrowser);
    extra("cold-dev", ["cold-dev-reload"], 36, { browser: true, sensitive: true });
    extra("not-found-head", ["not-found-metadata"], 76, browser);
    extra("parallel-slots", ["parallel-slots-parity", "both"], 190, quietBrowser);
    extra("stand-ins", ["stand-in-runtime"], 118, quiet);
    extra("metadata-policy", ["metadata-policy"], 61, browser);
    extra("dev-map-scaling", ["dev-map-scaling"], 55, { sensitive: true });
    test("cookie-transport", "tools/cookie-transport-parity.mjs", cases.filter((c) => c.file === "tools/cookie-transport-parity.mjs"), {
      ...heavy, sec: 68, browser: true, needs: ["browser-setup"],
      env: { COOKIE_EVIDENCE: "%EVIDENCE%" },
    });
    extra("multiple-documents", ["multiple-documents-parity", "%TEMP%/multiple-documents", "%STATE%/playwright"], 54, browser);
    extra("param-encoding-next", ["param-encoding", "%TEMP%/param-next"], 31, browser);
    extra("param-encoding-start", ["param-encoding", "%TEMP%/param-start", "--migrated"], 66, browser);
    extra("param-encoding-dev", ["param-encoding", "%TEMP%/param-dev", "--migrated", "--dev"], 46, quietBrowser);
    extra("native-optionals", ["suite-fixtures", "native-optionals"], 38);
    extra("fixture-request-connection", ["suite-fixtures", "request-connection"], 56);
    extra("fixture-intl-extension", ["suite-fixtures", "intl-extension-boundary"], 60);
    extra("fixture-slash-order", ["suite-fixtures", "default-slash-order"], 50);
    if (queryNavigationRequired) {
      extra("query-navigation-next", ["query-navigation", "next"], 38, quietBrowser);
      extra("query-navigation-start", ["query-navigation", "start"], 42, quietBrowser);
      extra("query-navigation-hooks", ["query-navigation", "start", "--hooks"], 45, quietBrowser);
    }
  }
  assert.equal(new Set(jobs.map((j) => j.id)).size, jobs.length, "duplicate job ID");
  for (const job of jobs) job.sec = timings[job.id] ?? job.sec;
  const priority = new Map(jobs.map((job) => [job.id, job.sec]));
  for (const job of jobs) for (const dependency of job.needs ?? []) {
    if (job.allowFailedPrerequisites) continue;
    priority.set(dependency, Math.max(priority.get(dependency), job.sec));
  }
  return {
    jobs: jobs.sort((a, b) => priority.get(b.id) - priority.get(a.id) || b.sec - a.sec || a.id.localeCompare(b.id)),
    skipped,
    ...(oneCase ? { selection: `Local case selection: ${oneCase.file} / ${oneCase.name}` }
      : selection?.files ? { selection: `Local change selection: ${selection.files.length} test files reached from ${selection.changes.length} changed files` }
      : selection?.fallback ? { selection: `Whole default gate: ${selection.fallback}` } : {}),
  };
}
