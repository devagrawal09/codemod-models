#!/usr/bin/env node
/**
 * Ranks the candidate pools in candidates.json by public registry download counts and writes
 * usage.json next to it. Only package names are sent, to the registries' public stats APIs:
 *
 * - npm: https://api.npmjs.org/downloads/point/last-month/<name>
 * - PyPI: https://pypistats.org/api/packages/<name>/recent (last_month)
 * - crates.io: https://crates.io/api/v1/crates/<name> (recent_downloads, 90 days)
 *
 * Run: node docs/security-models/data/fetch-usage.mjs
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
      if (response.status === 404) return { missing: true };
      if (response.ok) return await response.json();
      await sleep(1500 * (attempt + 1));
    } catch {
      await sleep(1500 * (attempt + 1));
    }
  }
  return { failed: true };
}

const sources = {
  npm: async (name) => {
    const json = await getJson(`https://api.npmjs.org/downloads/point/last-month/${name.replace("/", "%2F")}`);
    return json.missing || json.failed ? json : { downloads: json.downloads ?? 0, window: `${json.start}..${json.end}` };
  },
  pypi: async (name) => {
    const json = await getJson(`https://pypistats.org/api/packages/${name.toLowerCase()}/recent`);
    await sleep(350);
    return json.missing || json.failed ? json : { downloads: json.data?.last_month ?? 0, window: "last_month" };
  },
  crates: async (name) => {
    const json = await getJson(`https://crates.io/api/v1/crates/${name}`);
    await sleep(1100);
    return json.missing || json.failed ? json : { downloads: json.crate?.recent_downloads ?? 0, window: "recent_downloads (90 days)" };
  },
};

const out = { fetched: new Date().toISOString(), sources: { npm: "api.npmjs.org last-month", pypi: "pypistats.org recent.last_month", crates: "crates.io recent_downloads (90 days)" }, ecosystems: {} };
for (const [ecosystem, concepts] of Object.entries(pools)) {
  const names = [...new Set(Object.values(concepts).flat())];
  const counts = {};
  for (const name of names) counts[name] = await sources[ecosystem](name);
  const ranked = {};
  for (const [concept, list] of Object.entries(concepts)) {
    ranked[concept] = [...new Set(list)]
      .map((name) => ({ name, ...counts[name] }))
      .sort((a, b) => (b.downloads ?? -1) - (a.downloads ?? -1) || a.name.localeCompare(b.name));
  }
  out.ecosystems[ecosystem] = ranked;
}
writeFileSync(new URL("usage.json", here), JSON.stringify(out, null, 2) + "\n");
