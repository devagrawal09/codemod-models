#!/usr/bin/env node
/**
 * Writes ../LIBRARIES.md from usage.json: the tier-1 list (top 10 per ecosystem and concept, top 3
 * for sanitizer pools) and which of it round one models. The rule is in the file it writes.
 *
 * Run: node docs/security-models/data/make-libraries.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const usage = JSON.parse(readFileSync(new URL("usage.json", here), "utf8"));
const { builtins } = JSON.parse(readFileSync(new URL("candidates.json", here), "utf8"));

const TIER = (concept) => (concept.endsWith("-sanitizer") ? 3 : 10);
const ROUND_ONE = {
  npm: { crypto: 10, kms: 10, sql: 10, auth: 10, command: 5, "command-sanitizer": 3, path: 5, "path-sanitizer": 3, "http-client": 5, "http-client-sanitizer": 3, nosql: 5, "sensitive-action": 5 },
  crates: { crypto: 10 },
  pypi: {},
};
const millions = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1e3)}k`);

const lines = [
  "# Security models: library list",
  "",
  `Fetched ${usage.fetched.slice(0, 10)} from the registries' public download statistics (only package names were sent):`,
  "",
  "| Ecosystem | Source | Window |",
  "| --- | --- | --- |",
  "| npm | `api.npmjs.org/downloads/point/last-month/<name>` | last month |",
  "| PyPI | `pypistats.org/api/packages/<name>/recent` | last month |",
  "| crates.io | `crates.io/api/v1/crates/<name>` (`recent_downloads`) | last 90 days |",
  "",
  "This file was committed before any evaluation repository was chosen. It is generated: `data/candidates.json`",
  "holds the candidate pools (written from general knowledge of each ecosystem, before any number was fetched),",
  "`data/fetch-usage.mjs` fetched `data/usage.json`, and `data/make-libraries.mjs` wrote this file.",
  "",
  "## The rule",
  "",
  "1. **Pools.** One candidate pool per ecosystem and concept (`data/candidates.json`). A library may sit in several pools.",
  "2. **Tier 1** is the 10 most-downloaded libraries of each pool (3 for the sanitizer pools). Ties break by name.",
  "   Nothing else decides: not whether a test repository uses a library, and not how easy it is to model.",
  "3. **Platform built-ins** (Node.js, the web platform, the Python and Rust standard libraries) have no download",
  "   count and are always in scope.",
  "4. **Round one models** tier 1 of npm for the concepts its three workflows need: all 10 for `crypto`, `kms`, `sql` and",
  "   `auth` (the concepts that anchor the PQC, injection and auth-reach workflows), the top 5 for `command`, `path`,",
  "   `http-client`, `nosql` and `sensitive-action`, the top 3 of their sanitizer pools, and tier 1 of crates.io `crypto`.",
  "   Round one is JavaScript/TypeScript-heavy on purpose. Python and the rest of Rust are tier-1 lists here and design in",
  "   `DESIGN.md`; no Python library is modeled yet.",
  "5. A tier-1 library with no API of its pool's concept (a rate limiter in `auth`, a type-only crate in `crypto`) still gets",
  "   a model that says so. It is never dropped silently.",
  "6. A library below the cut is not modeled, whatever a test repository uses. A workflow lists an import of an",
  "   unmodeled library as `not modeled`, with the file and line; it never reports it as safe.",
  "7. The list changes only by re-running the fetch and applying this rule again. Every change is a commit to this file.",
  "",
  "Known limits of the rule, kept on purpose: download counts rank transitive dependencies (`jwa`, `cross-spawn`,",
  "`glob`) above libraries that applications call directly. Ranking by direct dependents would fit better; see the open",
  "questions in `DESIGN.md`.",
  "",
];

for (const [ecosystem, label] of [["npm", "npm"], ["pypi", "PyPI"], ["crates", "crates.io"]]) {
  lines.push(`## ${label}`, "");
  const platform = builtins[ecosystem] ?? {};
  if (Object.keys(platform).length) {
    lines.push("Platform built-ins, always in scope:", "");
    for (const [concept, names] of Object.entries(platform)) lines.push(`- \`${concept}\`: ${names.map((n) => `\`${n}\``).join(", ")}`);
    lines.push("");
  }
  for (const [concept, ranked] of Object.entries(usage.ecosystems[ecosystem])) {
    const found = ranked.filter((entry) => typeof entry.downloads === "number");
    if (!found.length) continue;
    const cut = TIER(concept);
    const modeled = ROUND_ONE[ecosystem][concept] ?? 0;
    lines.push(`### ${concept}`, "", "| # | Library | Downloads | Round one |", "| --- | --- | --- | --- |");
    found.slice(0, cut).forEach((entry, index) => {
      lines.push(`| ${index + 1} | \`${entry.name}\` | ${millions(entry.downloads)} | ${index < modeled ? "modeled" : "listed"} |`);
    });
    const below = found.slice(cut);
    const missing = ranked.filter((entry) => typeof entry.downloads !== "number").map((entry) => entry.name);
    lines.push("");
    if (below.length) lines.push(`Below the cut (${below.length}): ${below.map((entry) => `\`${entry.name}\` ${millions(entry.downloads)}`).join(", ")}.`, "");
    if (missing.length) lines.push(`No statistics (not on the registry, or the request failed): ${missing.map((n) => `\`${n}\``).join(", ")}.`, "");
  }
}
writeFileSync(new URL("../LIBRARIES.md", here), lines.join("\n"));
