#!/usr/bin/env node
/**
 * Fetches direct-dependent counts for every package of the candidate pools and writes
 * dependents.json next to this file. Only package names are sent, to public APIs:
 *
 * - npm: https://registry.npmjs.org/-/v1/search?text=<name> (the `dependents` of the exact match:
 *   packages on the registry that declare it)
 * - crates.io: https://crates.io/api/v1/crates/<name>/reverse_dependencies (meta.total: crates
 *   that declare it, any version)
 * - PyPI: https://api.deps.dev/v3alpha (directDependentCount of the package's default version;
 *   PyPI has no dependents API of its own, so this counts dependents of one version only)
 *
 * Run: node docs/security-models/data/fetch-dependents.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const { pools } = JSON.parse(readFileSync(new URL("candidates.json", here), "utf8"));
const headers = { "user-agent": "library-usage-survey (generic client)", accept: "application/json" };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(url, tries = 4) {
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const response = await fetch(url, { headers });
      if (response.status === 404) return null;
      if (response.ok) return await response.json();
    } catch {
      await sleep(500);
    }
    await sleep(1500 * (attempt + 1));
  }
  return undefined;
}

const sources = {
  npm: async (name) => {
    const json = await getJson(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(name)}&size=20`);
    await sleep(250);
    const hit = json?.objects?.find((object) => object.package.name === name);
    return hit ? Number(hit.dependents) : json === undefined ? undefined : null;
  },
  crates: async (name) => {
    const json = await getJson(`https://crates.io/api/v1/crates/${name}/reverse_dependencies?per_page=1`);
    await sleep(1100);
    return json ? json.meta?.total ?? 0 : json;
  },
  pypi: async (name) => {
    const base = `https://api.deps.dev/v3alpha/systems/pypi/packages/${encodeURIComponent(name.toLowerCase())}`;
    const pkg = await getJson(base);
    const version = pkg?.versions?.find((candidate) => candidate.isDefault)?.versionKey?.version;
    if (!version) return pkg === undefined ? undefined : null;
    const json = await getJson(`${base}/versions/${encodeURIComponent(version)}:dependents`);
    return json ? json.directDependentCount ?? 0 : json;
  },
};

const out = { fetched: new Date().toISOString(), sources: { npm: "registry.npmjs.org search, dependents of the exact match", crates: "crates.io reverse_dependencies meta.total", pypi: "deps.dev v3alpha directDependentCount of the default version" }, ecosystems: {} };
for (const [ecosystem, concepts] of Object.entries(pools)) {
  const counts = {};
  for (const name of [...new Set(Object.values(concepts).flat())]) {
    const value = await sources[ecosystem](name);
    counts[name] = value === undefined ? { failed: true } : value === null ? { missing: true } : { dependents: value };
  }
  out.ecosystems[ecosystem] = counts;
}
writeFileSync(new URL("dependents.json", here), JSON.stringify(out, null, 2) + "\n");
