#!/usr/bin/env node
/**
 * Fills dependents.json where the first source has no answer, from deps.dev
 * (https://api.deps.dev/v3alpha): the largest `directDependentCount` among a package's 8 most
 * recently published stable versions. deps.dev counts dependents per version, and the newest
 * versions often have no count yet, so one version alone is not a usable number.
 *
 * - PyPI: every package (PyPI has no dependents API of its own).
 * - npm: only packages the registry search did not return (deprecated packages are left out of it).
 *
 * Entries it writes carry `"source": "deps.dev"`. Run after fetch-dependents.mjs:
 * node docs/security-models/data/fetch-dependents-depsdev.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("dependents.json", import.meta.url);
const data = JSON.parse(readFileSync(file, "utf8"));
const headers = { "user-agent": "library-usage-survey (generic client)", accept: "application/json" };

async function getJson(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { headers });
      if (response.status === 404) return null;
      if (response.ok) return await response.json();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
  }
  return undefined;
}

async function largest(system, name) {
  const base = `https://api.deps.dev/v3alpha/systems/${system}/packages/${encodeURIComponent(system === "pypi" ? name.toLowerCase() : name)}`;
  const pkg = await getJson(base);
  if (!pkg?.versions) return pkg === undefined ? { failed: true } : { missing: true };
  const versions = pkg.versions.filter((v) => /^\d+(\.\d+)*$/.test(v.versionKey.version)).sort((a, b) => new Date(b.publishedAt ?? 0) - new Date(a.publishedAt ?? 0)).slice(0, 8);
  let best = null;
  for (const version of versions) {
    const json = await getJson(`${base}/versions/${encodeURIComponent(version.versionKey.version)}:dependents`);
    if (json && typeof json.directDependentCount === "number" && (best === null || json.directDependentCount > best.dependents)) best = { dependents: json.directDependentCount, version: version.versionKey.version };
  }
  return best ? { ...best, source: "deps.dev" } : { missing: true };
}

for (const name of Object.keys(data.ecosystems.pypi)) data.ecosystems.pypi[name] = await largest("pypi", name);
for (const [name, entry] of Object.entries(data.ecosystems.npm)) if (!("dependents" in entry)) data.ecosystems.npm[name] = await largest("npm", name);
data.sources.pypi = "deps.dev v3alpha: the largest directDependentCount among the 8 most recent stable versions";
data.sources.npmFallback = "deps.dev, the same way, for packages the registry search does not return";
data.fetchedDepsDev = new Date().toISOString();
writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
for (const system of ["npm", "pypi"]) console.log(system, "still missing:", Object.entries(data.ecosystems[system]).filter(([, entry]) => !("dependents" in entry)).map(([name]) => name).join(", "));
