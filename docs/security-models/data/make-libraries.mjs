#!/usr/bin/env node
/**
 * Writes ../LIBRARIES.md and tiers.json from usage.json (downloads) and dependents.json (direct
 * dependents). The rule is in the file it writes. tiers.json holds the round-two tier 1 and, for
 * comparison, what round one's downloads-only rule gave.
 *
 * Run: node docs/security-models/data/make-libraries.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, here), "utf8"));
const usage = read("usage.json");
const dependents = read("dependents.json");
const { builtins } = read("candidates.json");

/** Direct dependents count twice as much as downloads. */
const WEIGHT = { dependents: 2, downloads: 1 };
const TIER = (concept) => (concept.endsWith("-sanitizer") ? 3 : 10);
const ROUND_TWO = {
  npm: { crypto: 10, kms: 10, sql: 10, auth: 10, nosql: 10, command: 5, "command-sanitizer": 3, path: 5, "path-sanitizer": 3, "http-client": 5, "http-client-sanitizer": 3, "sensitive-action": 5, "session-cookie": 5, "tls-config": 5, log: 5 },
  crates: { crypto: 10 },
  pypi: { crypto: 10 },
};
// Added for the 2.1 PQC audit, not part of the blind round-two coverage.
const PYPI_TLS_2_1 = { requests: "2.32.5", httpx: "0.28.1", urllib3: "2.6.3", aiohttp: "3.13.3" };
const PYPI_AUTH_2_1 = {
  pyjwt: "`pyjwt-2` (2.15.1; JWT signing, verification and JWK loading)",
  authlib: "`authlib-1` (1.9.11; JOSE headers, JWS/JWT, JWE and key import)",
  "python-jose": "`python-jose-3` (3.5.0; JWS/JWT, JWE and JWK construction)",
  "djangorestframework-simplejwt": "`djangorestframework-simplejwt-5` (5.5.1; explicit TokenBackend algorithms, signing, verification and key loading)",
};
const KMS_MODELS = {
  pypi: {
    "google-cloud-kms": "`google-cloud-kms-py-3` (3.19.0; asymmetric key specs, signing, decryption, public-key retrieval and decapsulation)",
    "azure-keyvault-keys": "`azure-keyvault-keys-py-4` (4.12.0; RSA/EC key creation, signing and verification, RSA encryption and wrapping)",
    boto3: "`boto3-1` (1.44.20 with botocore 1.44.20; only the KMS client, including ML-DSA/ML-KEM key specs)",
    "aws-encryption-sdk": "`aws-encryption-sdk-4` (4.0.7; RSA wrapping in raw master-key providers; RSA keyrings from optional MPL 1.11.3)",
  },
  crates: {
    "aws-sdk-kms": "`aws-sdk-kms-1` (1.134.0; fluent asymmetric key specs, sign/verify, public-key retrieval, RSA encryption and ML-KEM)",
    vaultrs: "`vaultrs-0.8` (0.8.0; remote Vault Transit, PKI and SSH CA; reqwest TLS builder and environment defaults)",
    "google-cloud-kms": "`google-cloud-kms-crate-0.6` (0.6.0; key version templates, signing, public-key retrieval and raw gRPC asymmetric decryption)",
    azure_security_keyvault_keys: "`azure-security-keyvault-keys-1` (1.0.1; RSA/EC key creation, sign/verify, RSA encryption and wrapping)",
  },
};
const KMS_EXCLUSIONS = {
  hvac: "generic secret storage excluded from this KMS pass; the separate `vault-ssh-1` model covers Vault SSH CA",
  "google-cloud-secret-manager": "secret storage, not asymmetric key operations",
  "azure-keyvault-secrets": "secret storage, not asymmetric key operations",
  "aws-sdk-secretsmanager": "secret storage, not asymmetric key operations",
};
const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

/** Ranks of a list by a number, 1 for the largest; equal numbers share a rank. */
function ranks(entries, key) {
  const sorted = [...entries].sort((a, b) => b[key] - a[key]);
  const out = new Map();
  sorted.forEach((entry, index) => out.set(entry.name, index > 0 && sorted[index - 1][key] === entry[key] ? out.get(sorted[index - 1].name) : index + 1));
  return out;
}

function rankPool(ecosystem, pool) {
  const found = pool.filter((entry) => typeof entry.downloads === "number").map((entry) => ({ name: entry.name, downloads: entry.downloads, dependents: dependents.ecosystems[ecosystem][entry.name]?.dependents ?? 0, known: typeof dependents.ecosystems[ecosystem][entry.name]?.dependents === "number" }));
  const byDownloads = ranks(found, "downloads");
  const byDependents = ranks(found, "dependents");
  for (const entry of found) {
    entry.rankDownloads = byDownloads.get(entry.name);
    entry.rankDependents = byDependents.get(entry.name);
    entry.score = (WEIGHT.dependents * entry.rankDependents + WEIGHT.downloads * entry.rankDownloads) / (WEIGHT.dependents + WEIGHT.downloads);
  }
  const combined = [...found].sort((a, b) => a.score - b.score || a.rankDependents - b.rankDependents || a.name.localeCompare(b.name));
  const roundOne = [...found].sort((a, b) => b.downloads - a.downloads || a.name.localeCompare(b.name));
  return { combined, roundOne };
}

const lines = [
  "# Security models: library list (round two)",
  "",
  `Downloads were fetched ${usage.fetched.slice(0, 10)} and direct dependents ${dependents.fetched.slice(0, 10)}, from public registry APIs (only package names were sent):`,
  "",
  "| Ecosystem | Downloads | Direct dependents |",
  "| --- | --- | --- |",
  "| npm | `api.npmjs.org/downloads/point/last-month/<name>` | `registry.npmjs.org/-/v1/search`, the `dependents` of the exact match: packages on the registry that declare it |",
  "| PyPI | `pypistats.org/api/packages/<name>/recent` (last month) | `api.deps.dev/v3alpha`, `directDependentCount` of the package's default version. PyPI has no dependents API, so this counts dependents of one version only |",
  "| crates.io | `crates.io/api/v1/crates/<name>` (`recent_downloads`, 90 days) | `crates.io/api/v1/crates/<name>/reverse_dependencies` (`meta.total`): crates that declare it, any version |",
  "",
  "This file was committed before any round-two evaluation repository was chosen. It is generated: `data/candidates.json`",
  "holds the candidate pools (unchanged from round one), `data/usage.json` and `data/dependents.json` hold the numbers,",
  "and `data/make-libraries.mjs` wrote this file and `data/tiers.json`. Round one's list (downloads only) is this file at",
  "commit `cd07954`; `tiers.json` also holds it, and each pool below says what changed.",
  "",
  "## The rule",
  "",
  "1. **Pools.** One candidate pool per ecosystem and concept (`data/candidates.json`). A library may sit in several pools.",
  "2. **Two ranks per pool.** Each library is ranked in its pool by downloads and by direct dependents (1 is the most;",
  "   equal numbers share a rank; a library with no dependents count ranks as zero dependents).",
  `3. **Score** = (${WEIGHT.dependents} × dependents rank + ${WEIGHT.downloads} × downloads rank) / ${WEIGHT.dependents + WEIGHT.downloads}. Lower is better. Direct dependents count`,
  "   twice as much as downloads, because downloads also count every transitive install. Ties break by dependents rank,",
  "   then by name.",
  "4. **Tier 1** is the 10 best scores of each pool (3 for the sanitizer pools). Nothing else decides: not whether a test",
  "   repository uses a library, and not how easy it is to model.",
  "5. **Platform built-ins** have no counts and are always in scope.",
  "6. **Round two models** tier 1 of npm for the concepts its three workflows need: all 10 for `crypto`, `kms`, `sql`, `auth`",
  "   and `nosql`; the top 5 for `command`, `path`, `http-client`, `sensitive-action`, `session-cookie`, `tls-config` and `log`",
  "   (the last three because their middleware runs before routes, so an auth audit must know it is not a guard); the top 3 of",
  "   the sanitizer pools; and tier 1 of crates.io `crypto`. For 2.1's Python pass, tier 1 and tier 2 of PyPI `crypto`",
  "   are modeled too, plus the first four PyPI `tls-config` clients for 2.1 (not blind). The PyPI and crates.io `kms`",
  "   pools below also model SDKs that expose asymmetric operations; generic secret storage remains out of scope.",
  "7. A tier-1 library with no API of its pool's concept still gets a model that says so.",
  "8. A library below the cut is not modeled, whatever a test repository uses. A workflow lists an import of one as",
  "   `not modeled`; it never reports it as safe. Models written in round one for libraries that left the cut stay in",
  "   the repository and are no longer imported by a workflow.",
  "9. The list changes only by re-running the fetches and applying this rule again. Every change is a commit to this file.",
  "10. **Exceptions.** Dev may approve a model for a library below the cut. Each one is listed under \"Dev-approved",
  "    exceptions\" at the end, with the reason. It does not move the cut, and every score that depends on it is marked",
  "    as not blind.",
  "11. **Tier 2 (2.1 PQC).** Dev raised the tiers for Codemod 2.1, whose scope is the PQC audit: the npm and crates.io",
  "    `crypto` pools get a tier 2, a list Dev wrote (rule 9 does not produce it). npm tier 2 is the libraries below the cut",
  "    in score order from `elliptic` to `jsrsasign`, skipping some (each pool says which). crates.io tier 2 is the crates",
  "    the audit miss classification named (`rcgen`, already tier 1, `rsa`, `opaque-ke`, `webauthn-rs`, `russh`), the",
  "    RustCrypto post-quantum crates `ml-kem` and `ml-dsa`, and the next crates below the cut. Dev raised it after round",
  "    two was scored and after reading that classification (63% of PQC misses had no library model), so a score that",
  "    depends on a tier-2 model is not blind. Each pool lists tier 2 with what is modeled now.",
  "",
];
/**
 * Tier 2 of the crypto pools (rule 11): Dev's list, in order, with the model packages written for 2.1.
 * `models` empty means listed in tier 2 and not modeled yet; `why` says why when known. Libraries the list skips are computed.
 */
const TIER_TWO = {
  npm: {
    crypto: {
      list: [
        { name: "elliptic", models: ["`elliptic-6` (6.6.1)"] },
        { name: "ssh2", models: ["`ssh2-1` (1.17.0; no post-quantum kex in its defaults)"] },
        { name: "jwks-rsa", models: ["`jwks-rsa-3` (3.2.2)", "`jwks-rsa-4` (4.1.0)"] },
        { name: "openid-client", models: ["`openid-client-6` (6.9.1; 5.x not modeled)"] },
        { name: "selfsigned", models: ["`selfsigned-2` (2.4.1; RSA 1024 default)", "`selfsigned-5` (5.5.0; RSA 2048 default)"] },
        { name: "jws", models: ["`jws-4` (round one, verified for 2.1 against 4.0.1)"] },
        { name: "secp256k1", models: ["`secp256k1-4` (4.0.5)", "`secp256k1-5` (5.0.2)"] },
        { name: "@noble/ed25519", models: ["`noble-ed25519-3` (3.2.0)"] },
        { name: "@nestjs/jwt", models: ["`nestjs-jwt-11` (11.0.2)", "`nestjs-jwt-12` (12.0.5)"] },
        { name: "web-push", models: ["`web-push-3` (3.6.7)", "`web-push-4` (4.0.0)"] },
        { name: "sshpk", models: ["`sshpk-1` (1.18.0)"] },
        { name: "node-rsa", models: ["`node-rsa-1` (1.1.1)", "`node-rsa-2` (2.1.0)"] },
        { name: "libsodium-wrappers", models: ["`libsodium-wrappers-0.7` (0.7.16)", "`libsodium-wrappers-0.8` (0.8.4; ML-KEM-768 and X-Wing KEMs, PQ-safe)"] },
        { name: "@simplewebauthn/server", models: ["`simplewebauthn-server-13` (13.3.3)", "`simplewebauthn-server-14` (14.1.0; ML-DSA-44 first when supported)"] },
        { name: "@peculiar/x509", models: ["`peculiar-x509-1` (1.14.3)", "`peculiar-x509-3` (3.1.0; ML-DSA and SLH-DSA)"] },
        { name: "xml-crypto", models: ["`xml-crypto-6` (6.4.0)"] },
        { name: "node-jose", models: ["`node-jose-2` (2.2.0)"] },
        { name: "openpgp", models: ["`openpgp-6` (6.3.3; 5.x not modeled)"] },
        { name: "jsrsasign", models: ["`jsrsasign-11` (11.1.5)"] },
        { name: "@noble/post-quantum", models: ["`noble-post-quantum-0.5` (0.5.4)", "`noble-post-quantum-0.7` (0.7.1): ML-KEM, ML-DSA, SLH-DSA, FN-DSA and ML-KEM hybrids, all PQ-safe"] },
      ],
    },
  },
  crates: {
    crypto: {
      list: [
        { name: "rcgen", models: ["`rcgen-0.14` (tier 1; default key corrected to P-256)"] },
        { name: "rsa", models: ["`rsa-0.10` (0.10.0; 0.9 read too; 3072-bit Generate default in 0.10)"] },
        { name: "opaque-ke", models: ["`opaque-ke-4` (4.0.1; the cipher suite type decides)"] },
        { name: "webauthn-rs", models: ["`webauthn-rs-0.6` (0.6.2; ES256, ES384, RS256 allowed by default)"] },
        { name: "russh", models: ["`russh-0.66` (0.66.1, also `russh_keys`; mlkem768x25519 first in the default kex)"] },
        { name: "ml-kem", models: ["`ml-kem-0.3` (0.3.4; PQ-safe)"] },
        { name: "ml-dsa", models: ["`ml-dsa-0.1` (0.1.2; PQ-safe)"] },
        { name: "curve25519-dalek", models: ["`curve25519-dalek-4` (round one, verified for 2.1 against 4.1.3 and 5.1.0)"] },
        { name: "aws-lc-rs", models: ["`aws-lc-rs-1` (round one, verified for 2.1 against 1.19.0; adds ML-DSA)"] },
        { name: "x509-parser", models: ["`x509-parser-0.18` (0.18.1)"] },
        { name: "native-tls", models: ["`native-tls-0.2` (0.2.18)"] },
        { name: "x25519-dalek", models: ["`x25519-dalek-3` (3.0.0)"] },
        { name: "k256", models: ["`k256-0.14` (0.14.0)"] },
        { name: "p384", models: ["`p384-0.14` (0.14.0)"] },
      ],
    },
  },
};
/** Libraries below the cut that Dev approved a model for, with the reason. */
const EXCEPTIONS = [
  { ecosystem: "npm", pool: "path", name: "multer", score: "14.7", model: "`multer-2` (2.5.0)", approved: "2026-12-04", reason: "nexus-terminal review: upload names misread", note: "results on nexus-terminal's upload flows after this model are not blind" },
];
const tiers = { rule: { weight: WEIGHT, tier: "10 per pool, 3 for sanitizer pools" }, ecosystems: {} };
const summary = [];
for (const [ecosystem, label] of [["npm", "npm"], ["pypi", "PyPI"], ["crates", "crates.io"]]) {
  lines.push(`## ${label}`, "");
  const platform = builtins[ecosystem] ?? {};
  if (Object.keys(platform).length) {
    lines.push("Platform built-ins, always in scope:", "");
    for (const [concept, names] of Object.entries(platform)) lines.push(`- \`${concept}\`: ${names.map((n) => `\`${n}\``).join(", ")}`);
    lines.push("");
  }
  tiers.ecosystems[ecosystem] = {};
  for (const [concept, pool] of Object.entries(usage.ecosystems[ecosystem])) {
    const { combined, roundOne } = rankPool(ecosystem, pool);
    if (!combined.length) continue;
    const cut = TIER(concept);
    const modeled = ROUND_TWO[ecosystem][concept] ?? 0;
    const pypiTls = ecosystem === "pypi" && concept === "tls-config";
    const pypiAuth = ecosystem === "pypi" && concept === "auth";
    const kms = concept === "kms" ? KMS_MODELS[ecosystem] : undefined;
    const now = combined.slice(0, cut).map((entry) => entry.name);
    const before = roundOne.slice(0, cut).map((entry) => entry.name);
    const entered = now.filter((name) => !before.includes(name));
    const left = before.filter((name) => !now.includes(name));
    const modeledNames = pypiTls ? now.filter((name) => Object.hasOwn(PYPI_TLS_2_1, name))
      : pypiAuth ? now.filter((name) => Object.hasOwn(PYPI_AUTH_2_1, name))
      : kms ? now.filter((name) => Object.hasOwn(kms, name))
      : now.slice(0, modeled);
    tiers.ecosystems[ecosystem][concept] = { tier1: now, modeled: modeledNames, roundOneTier1: before, entered, left };
    if (modeled) summary.push({ ecosystem, concept, modeled: now.slice(0, modeled), entered: now.slice(0, modeled).filter((name) => !roundOne.slice(0, ecosystem === "npm" && ["crypto", "kms", "sql", "auth"].includes(concept) ? 10 : ecosystem === "crates" || ecosystem === "pypi" ? 10 : concept.endsWith("-sanitizer") ? 3 : 5).map((entry) => entry.name).includes(name)) });
    lines.push(`### ${concept}`, "", "| # | Library | Dependents (rank) | Downloads (rank) | Score | Round two |", "| --- | --- | --- | --- | --- | --- |");
    combined.slice(0, cut).forEach((entry, index) => {
      const tlsVersion = pypiTls && Object.hasOwn(PYPI_TLS_2_1, entry.name) && PYPI_TLS_2_1[entry.name];
      const authModel = pypiAuth && Object.hasOwn(PYPI_AUTH_2_1, entry.name) && PYPI_AUTH_2_1[entry.name];
      const kmsModel = kms && Object.hasOwn(kms, entry.name) && kms[entry.name];
      const kmsExclusion = kms && Object.hasOwn(KMS_EXCLUSIONS, entry.name) && KMS_EXCLUSIONS[entry.name];
      const status = authModel ? `modeled: ${authModel}` : tlsVersion ? `modeled in 2.1 (${tlsVersion})` : kmsModel ? `modeled: ${kmsModel}`
        : kmsExclusion ? `listed: ${kmsExclusion}` : index < modeled ? "modeled" : "listed";
      lines.push(`| ${index + 1} | \`${entry.name}\` | ${entry.known ? short(entry.dependents) : "n/a"} (${entry.rankDependents}) | ${short(entry.downloads)} (${entry.rankDownloads}) | ${entry.score.toFixed(2)} | ${status} |`);
    });
    lines.push("");
    lines.push(entered.length || left.length ? `Against round one: entered ${entered.map((n) => `\`${n}\``).join(", ") || "none"}; left ${left.map((n) => `\`${n}\``).join(", ") || "none"}.` : "Against round one: the same libraries.", "");
    const below = combined.slice(cut);
    if (below.length) lines.push(`Below the cut (${below.length}): ${below.map((entry) => `\`${entry.name}\` ${entry.score.toFixed(1)}`).join(", ")}.`, "");
    const two = TIER_TWO[ecosystem]?.[concept];
    if (two) {
      const at = (name) => combined.findIndex((entry) => entry.name === name);
      lines.push("Tier 2 (rule 11, Codemod 2.1 PQC):", "", "| Library | Pool rank | Score | 2.1 |", "| --- | --- | --- | --- |");
      for (const entry of two.list) {
        const index = at(entry.name);
        const status = entry.models.length ? `modeled: ${entry.models.join(", ")}` : entry.why ? `not modeled: ${entry.why}` : "not modeled yet";
        lines.push(`| \`${entry.name}\` | ${index < 0 ? "not in the pool" : index + 1} | ${index < 0 ? "n/a" : combined[index].score.toFixed(2)} | ${status} |`);
      }
      lines.push("");
      const last = Math.max(...two.list.map((entry) => at(entry.name)));
      const skipped = combined.slice(cut, last + 1).filter((entry) => !two.list.some((item) => item.name === entry.name));
      if (skipped.length) lines.push(`Below the cut, between the first and the last tier-2 library, and not in Dev's list: ${skipped.map((entry) => `\`${entry.name}\``).join(", ")}.`, "");
      tiers.ecosystems[ecosystem][concept].tier2 = two.list.map((entry) => ({ name: entry.name, modeled: entry.models.length > 0 }));
    }
  }
}
lines.push(
  "## Framework continuation models", "",
  "These describe middleware execution, not crypto APIs; they do not change the library ranks.", "",
  "| Framework | API covered | Model |", "| --- | --- | --- |",
  "| `koa` 2.x/3.x | Ordered `app.use` middleware | `koa-3` |",
  "| `koa-router` 14.x, `@koa/router` 15.x | Same-route verb middleware in registration order | `koa-3` |", "",
  "## Dev-approved exceptions", "", "Below the cut, modeled because Dev approved it (rule 10). Scores that depend on one are not blind.", "", "| Ecosystem | Pool | Library | Score | Model | Approved | Reason | Note |", "| --- | --- | --- | --- | --- | --- | --- | --- |",
);
for (const entry of EXCEPTIONS) lines.push(`| ${entry.ecosystem} | \`${entry.pool}\` | \`${entry.name}\` | ${entry.score} | ${entry.model} | ${entry.approved} | ${entry.reason} | ${entry.note} |`);
lines.push("");
writeFileSync(new URL("../LIBRARIES.md", here), lines.join("\n"));
writeFileSync(new URL("tiers.json", here), JSON.stringify(tiers, null, 2) + "\n");
for (const row of summary) console.log(row.ecosystem, row.concept.padEnd(22), row.modeled.join(", "), row.entered.length ? `| NEW: ${row.entered.join(", ")}` : "");
