import { awsLcRs } from "@codemod-models/aws-lc-rs-1";
import { awsSdkKms } from "@codemod-models/aws-sdk-kms-1";
import { azureSecurityKeyvaultKeys } from "@codemod-models/azure-security-keyvault-keys-1";
import { googleCloudKmsCrate } from "@codemod-models/google-cloud-kms-crate-0.6";
import { curve25519Dalek } from "@codemod-models/curve25519-dalek-4";
import { ecdsa } from "@codemod-models/ecdsa-0.17";
import { ed25519Compact } from "@codemod-models/ed25519-compact-1";
import { ed25519Dalek } from "@codemod-models/ed25519-dalek-3";
import { ellipticCurve } from "@codemod-models/elliptic-curve-0.14";
import { hyperRustls } from "@codemod-models/hyper-rustls-0.27";
import { ironrdpTokio } from "@codemod-models/ironrdp-tokio-0.12";
import { jsonwebtokenCrate as jsonwebtokenCrate11 } from "@codemod-models/jsonwebtoken-crate-11";
import { jsonwebtokenCrate } from "@codemod-models/jsonwebtoken-crate-12";
import { k256 } from "@codemod-models/k256-0.14";
import { ldap3 } from "@codemod-models/ldap3-0.12";
import { lettre } from "@codemod-models/lettre-0.11";
import { mlDsa } from "@codemod-models/ml-dsa-0.1";
import { mlKem } from "@codemod-models/ml-kem-0.3";
import { nativeTls } from "@codemod-models/native-tls-0.2";
import { oauth2 } from "@codemod-models/oauth2-5";
import { opaqueKe } from "@codemod-models/opaque-ke-4";
import { pem } from "@codemod-models/pem-3";
import { openidconnect } from "@codemod-models/openidconnect-4";
import { openssl } from "@codemod-models/openssl-0.10";
import { p256 } from "@codemod-models/p256-0.14";
import { opensk } from "@codemod-models/opensk-0.1";
import { p384 } from "@codemod-models/p384-0.14";
import { pkcs8 } from "@codemod-models/pkcs8-0.10";
import { poem } from "@codemod-models/poem-3";
import { rcgen } from "@codemod-models/rcgen-0.14";
import { reqwest } from "@codemod-models/reqwest-0.13";
import { ring } from "@codemod-models/ring-0.17";
import { quinn } from "@codemod-models/quinn-0.11";
import { rsa } from "@codemod-models/rsa-0.10";
import { russh } from "@codemod-models/russh-0.66";
import { rustls } from "@codemod-models/rustls-0.23";
import { rustlsNativeCerts } from "@codemod-models/rustls-native-certs-0.8";
import { rustlsPkiTypes } from "@codemod-models/rustls-pki-types-1";
import { rustlsPemfile } from "@codemod-models/rustls-pemfile-2";
import { rustlsWebpki } from "@codemod-models/rustls-webpki-0.103";
import { signature } from "@codemod-models/signature-2";
import { spki } from "@codemod-models/spki-0.7";
import { tokioNativeTls } from "@codemod-models/tokio-native-tls-0.3";
import { tokioRustls } from "@codemod-models/tokio-rustls-0.26";
import { tonic } from "@codemod-models/tonic-0.14";
import { wtransport } from "@codemod-models/wtransport-0.7";
import { vaultrs } from "@codemod-models/vaultrs-0.8";
import { wasefire } from "@codemod-models/wasefire-0.8";
import { webauthnRs } from "@codemod-models/webauthn-rs-0.6";
import { webrtc } from "@codemod-models/webrtc-0.21";
import { x25519Dalek } from "@codemod-models/x25519-dalek-3";
import { x509Cert } from "@codemod-models/x509-cert-0.3";
import { x509Parser } from "@codemod-models/x509-parser-0.18";
import { parse, type NodeType } from "codemod/ast-grep";
import { createFile, files } from "codemod/files";
import { lookup } from "codemod/semantic";
import { commitChanges, forEachFile, step, type WorkflowContext } from "codemod/workflow";
import { cryptoCli } from "@codemod-models/crypto-cli-1";
import { cryptoInventory, type EntryAt, type JsFile, type RustFileScan, type RustReexport, type Use } from "@codemod-models/crypto-inventory-1";
import { express as express4 } from "@codemod-models/express-4";
import { express as express5 } from "@codemod-models/express-5";
import { hono } from "@codemod-models/hono-4";
import { koa, contextFlowMeta } from "@codemod-models/koa-3";
import { next } from "@codemod-models/next-16";
import { scanCrypto } from "@codemod-models/scan-crypto-1";
import { type FrameworkSecurity, type JsLanguage, type LibrarySecurity, type Manifest, securityFacts } from "@codemod-models/security-facts-1";
import { commandUses, isCommandFile, withoutReplacedCommands } from "./src/commands.ts";
import { helmUses, isHelmTemplate } from "./src/helm.ts";
import { annotateSyntactic, extractScriptBlocks, isComponentFile, librariesFor, matchScript, mergeObservations } from "./src/embedded-scripts.ts";
import { REPORT_DIR, REVIEW_FILE, type ReviewLoad, buildReport, gitignoreFailMessage, gitignoreHides, languageCoverage, nameOf, reviewOverlay, staleReportFiles, unitOf } from "./src/report.ts";
import { wrapperSites } from "./src/wrappers.ts";
import { pyModels } from "./src/py-models.ts";
import { scanPython } from "./src/python-scan.ts";
import { applyJsReceivers } from "./src/receiver-scan.ts";
import { enrichRust, enrichRustTraitCallers } from "./src/rust-scan.ts";
import { scopedRustScans } from "./src/rust-callers.ts";
import { isTestPath, TEST_SCRIPT_GLOBS } from "./src/test-context.ts";
import { attachRustReach } from "./src/rust-reach.ts";

/** Parameters, all optional: `npx codemod @codemod/pqc-audit` with none audits the current directory. */
type Params = {
  /** Repository name in the report and the findings' scope. Default: the target directory's name. */
  name?: string;
  /** Coverage unit id in the Factory format. Default: `repo/<name>`. */
  unit?: string;
  /** Path, inside the target, of a review file that rates code-determined findings. Default: `.pqc-review.json` when present. */
  review?: string;
  /** Review entries given inline, as JSON, instead of a file. */
  reviewJson?: unknown;
  /** Date (YYYY-MM-DD) recorded in the CBOMs and the report. Left out by default so two runs are byte-identical. */
  asOf?: string;
  /** `summary` (default): the run's output is the counts. `full`: the `pqc-audit/2` output plus the report data, for scripts and tests. */
  output?: string;
  /** Narrow the scan (globs, JSON arrays as text are read). Defaults cover the whole repository. */
  include?: string | string[];
  ts?: string | string[];
  tsx?: string | string[];
  js?: string | string[];
  /** Opt back into full per-file semantic scans of JS and TS tests. */
  includeJsTests?: string | boolean;
  rust?: string | string[];
  /** Python files. `[]` turns the Python pass off. */
  py?: string | string[];
  walk?: string | string[];
  /** 2.0-era alias: `formats=true` is `output=full`. */
  formats?: string | boolean;
};

/** Text files the candidate scan reads. */
const TEXT_GLOBS = [
  "**/*.{js,cjs,mjs,jsx,ts,tsx,mts,cts,py,go,rs,java,kt,rb,php,cs,swift,scala,svelte,vue}",
  "**/*.{json,yaml,yml,toml,ini,cfg,conf,properties,xml,tf,hcl,sh,bash,md}",
  "**/{Dockerfile,Cargo.lock,go.sum,Gemfile,Gemfile.lock,Pipfile,sshd_config,ssh_config,nginx.conf,Makefile,makefile,GNUmakefile,justfile,Justfile}",
  "**/*.{mk,zsh,ps1,dockerfile,tpl}",
  "**/Dockerfile.*",
  // Dependency manifests the scanner matches crypto libraries in (REPORT.md "Dependencies"); lock files give names only.
  "**/{yarn.lock,bun.lock,poetry.lock,uv.lock,Pipfile.lock,Gemfile.lock,build.gradle,build.gradle.kts}",
  "**/requirements*.txt",
];
/** Languages the candidate scan reads but no semantic pass classifies. Python is covered when the Python pass runs. */
const NOT_COVERED: Record<string, string> = { py: "Python", go: "Go", java: "Java", kt: "Kotlin", rb: "Ruby", php: "PHP", cs: "C#", swift: "Swift", scala: "Scala", jsx: "JSX (JavaScript)" };
/** Source languages the candidate scan does not read at all. */
const NOT_READ_SOURCE: Record<string, string> = { c: "C", h: "C/C++ header", cc: "C++", cpp: "C++", hpp: "C++", m: "Objective-C", mm: "Objective-C++", ex: "Elixir", exs: "Elixir", erl: "Erlang", hs: "Haskell", lua: "Lua", pl: "Perl", dart: "Dart", zig: "Zig", sol: "Solidity", ps1: "PowerShell", sql: "SQL", gradle: "Gradle", mdx: "MDX", html: "HTML", txt: "text", patch: "patch", lock: "lockfile" };
/** Dependencies, build output and VCS directories. */
const IGNORED_DIR = /(^|\/)(node_modules|\.git|target|dist|build|out|\.next|\.turbo|vendor|coverage|\.venv|venv|__pycache__|\.terraform|\.tox|\.mypy_cache|\.pytest_cache)\//;
const TEST_SCAN_LIMIT = "JavaScript and TypeScript tests: direct library calls matched syntactically; cross-file resolution, wrapper discovery starting in a test, and call-graph reach for these matches are not run. Use --param includeJsTests=true for full test analysis.";
const jsLanguage = (path: string): JsLanguage => /\.tsx$/.test(path) ? "tsx" : /\.[cm]?ts$/.test(path) ? "typescript" : "javascript";
type SyntaxKinds = Record<string, NodeType>;
/** What this workflow does not run, with the reason. */
const NOT_RUN = [
  "types(\"typescript\") — tried for a method receiver; if the target has no typescript@7, symbols().definition and the annotation stand in, and an unresolved receiver is left as it was",
  "runtime/live probes — out of scope: code and config only",
  "Svelte and Vue inline script blocks are parsed as JavaScript or TypeScript and matched on literal arguments; they are not in the semantic index (coverage: syntactic)",
  "openssl, ssh-keygen, keyless cosign and signing actions are findings with evidence_level command; no call-graph reach",
  "Helm templates: Sprig genPrivateKey / genCA / genSelfSignedCert / genSignedCert (and WithKey) are findings with evidence_level command; sizes from Sprig crypto.go",
  "trait-impl resolution — a call through Ecdsa, EcSecretKey, Ecdh or Ed25519 in libraries/opensk is not followed to the wasefire impl; the impl's own calls (src/env/crypto) are",
];

/**
 * Post-quantum crypto audit: an audit-only public-key inventory of one repository.
 *
 * ```sh
 * cd <repo> && npx codemod@next @codemod/pqc-audit          # then open pqc-report/report.html
 * codemod workflow run -w workflow.ts --target <repo>        # from a checkout of this package
 * ```
 *
 * No parameter is needed (see `Params` for the optional ones). The run writes `pqc-report/`
 * (`report.html`, `REPORT.md`, `findings.json`, `cbom.json`, and `factory/` with the findings,
 * coverage ledger and CBOM in the schema of Factory-AI/migrate-post-quantum), prints a short
 * summary, and returns the counts as its output (`--param output=full`: everything). It changes
 * no other file, reads `.pqc-review.json` when present, and never scans `pqc-report/` or the
 * review file.
 *
 * Based on Factory-AI/migrate-post-quantum @ 6f636d23 (MIT): its line scanner and pattern file
 * (`scan-crypto-1`) give the candidate locations; the library and crate models' crypto facts,
 * read by `crypto-inventory-1` with Codemod's semantic lookups, say what a call really is. A
 * candidate is a place to read, never a finding. Library coverage is the model set: an import
 * of a library no model covers is listed (`coverage.models.notModeled`), and a call into a
 * modeled library that no fact covers is listed (`coverage.models.notInApiTable`). Each
 * JavaScript and TypeScript finding has its reach: the callers of the function around it,
 * walked with `callGraph` up to the entry points `entryPoints` knows (package exports) and the
 * route handlers and server actions of the Express, Hono and Next.js models. A function of the
 * repository that forwards an argument into a modeled crypto call is a wrapper: each of its call
 * sites is a finding (`via wrapper X at file:line`), linked to the library call, and that library
 * call is not counted again. The chain is at most 2 wrappers deep. Python files are read the same
 * way against the PyPI crypto models (`pyModels`): import aliases, `from` imports and attribute
 * access, including a library default when the argument is omitted. A method named like crypto
 * (`key.sign()`, `x.encrypt()`) whose receiver is a class or interface of this repository is not
 * a finding and not a lookalike. A parameter annotated with a modeled library type is classified
 * from that type; a receiver whose type does not resolve is left as it was. Reach for a Python finding is
 * the call graph when it answers, otherwise unknown. Rust walks resolved callers to known
 * entry points, including binary main, public library API and modeled route handlers. Test-only
 * paths are reported separately. Inline `<script>` blocks in `.svelte` and `.vue` are parsed as JavaScript or TypeScript and matched on literal arguments (coverage: syntactic, not in the semantic index). `openssl` and `ssh-keygen` in shell scripts, Dockerfile `RUN`, Makefiles and CI `run:` steps, keyless `cosign sign` and signing `uses:` steps, and Sprig calls in Helm `templates/*.yaml` and `templates/*.tpl` are findings with `evidence_level` `command`. No network, no AI,
 * no key material, no text of the target in the output beyond allow-listed algorithm identifiers.
 */
export default async function pqcAudit(ctx: WorkflowContext<Params>) {
  const p: Params = ctx.params ?? {};
  const list = (value: string | string[] | undefined, fallback: string[]) => (value === undefined ? fallback : Array.isArray(value) ? value : (() => {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as string[]) : [value];
    } catch {
      return [value];
    }
  })());
  const name = String(p.name ?? nameOf(ctx.target));
  const scope = { kind: "repository", name, unit: String(p.unit ?? unitOf(name)) };
  const include = list(p.include, TEXT_GLOBS);
  const tsGlobs = list(p.ts, ["**/*.ts", "**/*.mts", "**/*.cts"]);
  const tsxGlobs = list(p.tsx, ["**/*.tsx"]);
  const jsGlobs = list(p.js, ["**/*.js", "**/*.cjs", "**/*.mjs"]);
  const rustGlobs = list(p.rust, ["**/*.rs"]);
  const pyGlobs = list(p.py, ["**/*.py"]);
  const walkRoots = list(p.walk, ["."]);
  const full = p.output === "full" || p.formats === true || p.formats === "true";
  const asOf = typeof p.asOf === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.asOf) ? p.asOf : null;
  // The workflow's own files (its report, its review input) are never scanned or counted.
  const reviewPath = String(p.review ?? REVIEW_FILE);

  const listing = await step("1 · File names; secret and key files (names only, not opened)", () => {
    const scan = scanCrypto();
    const names = new Set<string>();
    for (const root of walkRoots) for (const file of files.list(root === "." ? "**/*" : `${root.replace(/\/$/, "")}/**/*`)) if (file !== reviewPath && !file.startsWith(`${REPORT_DIR}/`)) names.add(file);
    const all = [...names].sort();
    const found = all.filter((file) => !IGNORED_DIR.test(file) && (scan.isSecretFile(file) || scan.isKeyFile(file))).map((file) => ({ file, reason: scan.isSecretFile(file) ? "secret-file name" : "key-or-certificate file name" }));
    const manifests: Manifest[] = [];
    for (const path of all.filter((file) => /(^|\/)package\.json$/.test(file) && !IGNORED_DIR.test(file))) {
      const read = securityFacts().manifest(path, files.read(path));
      if (read) manifests.push(read);
    }
    return { found, all, manifests, exclude: [...scan.secretGlobs, ...scan.ignoredDirGlobs, `${REPORT_DIR}/**`, reviewPath] };
  });
  const exclude = listing.exclude;

  const text = await step(
    "2 · Candidate locations (upstream scan-crypto patterns, file:line only) and crypto command lines",
    forEachFile({ include, exclude }, (file) => {
      const { candidates, suppressed } = scanCrypto().candidates(file.path, file.text);
      return { file: file.path, candidates, suppressed, commands: cryptoCli().commands(file.path, file.text) };
    }),
  );

  const scriptGlobs = [...tsGlobs, ...tsxGlobs, ...jsGlobs];
  const fullTestScan = p.includeJsTests === true || p.includeJsTests === "true";
  // Selectors scope these passes, not the 2.1 engine's shared workspace index.
  const scriptExclude = fullTestScan ? exclude : [...exclude, ...TEST_SCRIPT_GLOBS];
  // Entry points are for reach. Koa context stores are separate value evidence,
  // not evidence that a route is mounted or that a request can reach it.
  const frameworkFiles = scriptGlobs.length
    ? (
        await step(
          "3-pre · Framework entry points and Koa middleware context flow",
          forEachFile({ include: scriptGlobs, exclude: scriptExclude }, (file) => {
            const language = jsLanguage(file.path);
            const versions = securityFacts().declaredFor(listing.manifests, file.path);
            const express = securityFacts().modeledMajor(versions.express, ["4", "5"]) === "4" ? express4({ checkVersion: false, inferApps: true }) : express5({ checkVersion: false, inferApps: true });
            const frameworks: FrameworkSecurity[] = [express.security(), hono({ checkVersion: false }).security(), next({ checkVersion: false }).security()];
            const root = parse(file, { language }).root();
            const { loc } = securityFacts().syntax;
            const found: EntryAt[] = [];
            for (const framework of frameworks) for (const hit of framework.entryPoints(root)) if (hit.fn) found.push({ ...loc(hit.fn), kind: hit.kind, label: hit.label });
            const model = koa(language);
            const reads = model.chains(root).flatMap((chain) => model.contextReads(chain)).map(({ read, value }) =>
              ({ file: loc(read).file, read: read.key(), value: value?.key() ?? null }));
            return found.length || reads.length ? { entries: found, reads } : undefined;
          }),
        )
      ).outputs
    : [];
  const entries = frameworkFiles.flatMap((file) => file.entries);
  // A handler can run on multiple chains. Keep only reads for which every
  // observed registration agrees on the store.
  const storesByFile: Record<string, [string, string][]> = Object.create(null);
  const candidates = new Map<string, { file: string; value: string | null }>();
  for (const { reads } of frameworkFiles) for (const { file, read, value } of reads) {
    const prior = candidates.get(read);
    candidates.set(read, { file, value: !prior || prior.value === value ? value : null });
  }
  for (const [read, { file, value }] of candidates) if (value) (storesByFile[file] ??= []).push([read, value]);

  const scripts = scriptGlobs.length
    ? await step(
        "3 · TypeScript, TSX, JavaScript: library crypto facts by symbols, dataflow, callGraph, entryPoints",
        forEachFile({ include: scriptGlobs, exclude: scriptExclude }, async (file): Promise<JsFile | undefined> => {
          const language = jsLanguage(file.path);
          const libraries = librariesFor(listing.manifests, file.path);
          const facts = securityFacts();
          const ctx = facts.context(libraries, language);
          const root = parse(file, { language }).root();
          try {
            const stores = storesByFile[file.path];
            if (stores?.length) ctx.lookups.contextSources = lookup(stores.map(([read, value]) => [read, value, contextFlowMeta] as const));
          } catch {
            // If a node cannot be restored, keep the ordinary semantic scan.
          }
          const scan = await cryptoInventory().scan(root, ctx, { entries, isTestPath }) ??
            { file: file.path, uses: [], headers: [], lookalikes: [], markers: [], notInApiTable: [], models: [] };
          // A repository-defined receiver is not a crypto lookalike. A modeled type can add uses.
          try {
            await applyJsReceivers(root, scan, libraries, language);
          } catch {
            // Unresolved: the inventory's lookalikes stand.
          }
          const kept = scan.uses.length + scan.headers.length + scan.lookalikes.length + scan.markers.length + scan.notInApiTable.length;
          const notModeled = facts.unmodeled(root, ctx.index);
          // A file that only calls a local wrapper has no modeled import. Its call sites are still findings.
          const wrappers = await wrapperSites(root, ctx, scan.uses, entries);
          if (!kept && !notModeled.length && !wrappers.length) return undefined;
          return JSON.parse(JSON.stringify({ ...scan, language, notModeled, wrappers })) as JsFile;
        }),
      )
    : { outputs: [] as JsFile[], failures: [] as { path: string; error: string }[] };

  const reexports = rustGlobs.length
    ? (
        await step(
          "3d-pre · Rust: pub use re-exports of modeled crates",
          forEachFile({ include: rustGlobs, exclude, language: "rust" }, (file) => {
            const crates: LibrarySecurity[] = [...rustls().security(), ...rustlsPkiTypes().security(), ...tokioRustls().security(), ...ring().security(), ...ed25519Dalek().security(), ...hyperRustls().security(), ...ironrdpTokio().security(), ...openssl().security(), ...rcgen().security(), ...jsonwebtokenCrate11().security(), ...jsonwebtokenCrate().security(), ...p256().security(), ...rustlsPemfile().security(), ...reqwest().security(), ...poem().security(), ...rustlsNativeCerts().security(), ...awsLcRs().security(), ...curve25519Dalek().security(), ...k256().security(), ...mlDsa().security(), ...mlKem().security(), ...nativeTls().security(), ...opaqueKe().security(), ...pem().security(), ...p384().security(), ...rsa().security(), ...russh().security(), ...webauthnRs().security(), ...x25519Dalek().security(), ...x509Parser().security(), ...wasefire().security(), ...ecdsa().security(), ...ellipticCurve().security(), ...ldap3().security(), ...lettre().security(), ...oauth2().security(), ...openidconnect().security(), ...tokioNativeTls().security(), ...vaultrs().security(), ...awsSdkKms().security(), ...googleCloudKmsCrate().security(), ...azureSecurityKeyvaultKeys().security(), ...webrtc().security(), ...x509Cert().security(), ...pkcs8().security(), ...rustlsWebpki().security(), ...signature().security(), ...spki().security(), ...tonic().security(), ...quinn().security(), ...wtransport().security()];
            const versions = cryptoInventory().crateVersions(file.path, (path) => { try { return files.exists(path) ? files.read(path) : null; } catch { return null; } });
            return cryptoInventory().rustReexports(parse(file).root(), file.path, [...crates, ...ed25519Compact().security(), ...opensk().security()], versions) ?? undefined;
          }),
        )
      ).outputs
    : ([] as RustReexport[]);
  const rust = rustGlobs.length
    ? await step(
        "3d · Rust: modeled crate uses, header reads (types, symbols, callGraph)",
        forEachFile({ include: rustGlobs, exclude, language: "rust" }, async (file) => {
          const crates: LibrarySecurity[] = [...rustls().security(), ...rustlsPkiTypes().security(), ...tokioRustls().security(), ...ring().security(), ...ed25519Dalek().security(), ...hyperRustls().security(), ...ironrdpTokio().security(), ...openssl().security(), ...rcgen().security(), ...jsonwebtokenCrate11().security(), ...jsonwebtokenCrate().security(), ...p256().security(), ...rustlsPemfile().security(), ...reqwest().security(), ...poem().security(), ...rustlsNativeCerts().security(), ...awsLcRs().security(), ...curve25519Dalek().security(), ...k256().security(), ...mlDsa().security(), ...mlKem().security(), ...nativeTls().security(), ...opaqueKe().security(), ...pem().security(), ...p384().security(), ...rsa().security(), ...russh().security(), ...webauthnRs().security(), ...x25519Dalek().security(), ...x509Parser().security(), ...wasefire().security(), ...ecdsa().security(), ...ellipticCurve().security(), ...ldap3().security(), ...lettre().security(), ...oauth2().security(), ...openidconnect().security(), ...tokioNativeTls().security(), ...vaultrs().security(), ...awsSdkKms().security(), ...googleCloudKmsCrate().security(), ...azureSecurityKeyvaultKeys().security(), ...webrtc().security(), ...x509Cert().security(), ...pkcs8().security(), ...rustlsWebpki().security(), ...signature().security(), ...spki().security(), ...tonic().security(), ...quinn().security(), ...wtransport().security()];
          const versions = cryptoInventory().crateVersions(file.path, (path) => { try { return files.exists(path) ? files.read(path) : null; } catch { return null; } });
          const root = parse(file).root();
          crates.push(...ed25519Compact().security(), ...opensk().security());
          const scan = await cryptoInventory().scanRust(root, crates, reexports, versions);
          // Curve on a wrapper type, Shared::new / shared as key-agreement, public / export as key-export.
          return await enrichRust(root, scan, file.text, crates, file.path, versions);
        }),
      )
    : { outputs: [] as RustFileScan[], failures: [] as { path: string; error: string }[] };

  const python = pyGlobs.length
    ? await step(
        "3e · Python: PyPI crypto facts by symbols, dataflow and callGraph",
        forEachFile({ include: pyGlobs, exclude, language: "python" }, async (file) => {
          // Inside the step: the engine rejects a model call outside one.
          const libraries = pyModels.flatMap((model) => model().security());
          const root = parse(file, { language: "python" }).root();
          return (await scanPython(root, file.text, libraries)) ?? undefined;
        }),
      )
    : { outputs: [] as { file: string; uses: unknown[]; notInApiTable: { api: string; file: string; line: number }[]; models: string[] }[], failures: [] as { path: string; error: string }[] };

  // Svelte/Vue are not in the semantic index: parse each inline <script> with its own grammar and
  // match literal arguments. openssl / ssh-keygen / cosign lines, signing actions and Sprig calls
  // in Helm templates are findings (evidence_level command).
  const extra = await step("3f · Svelte and Vue script blocks (syntactic), command lines and Helm templates", () => {
    const uses: ReturnType<typeof matchScript> = [];
    const commands: ReturnType<typeof commandUses> = [];
    const failures: { path: string; error: string }[] = [];
    for (const file of listing.all) {
      if (IGNORED_DIR.test(file) || file === reviewPath || file.startsWith(`${REPORT_DIR}/`)) continue;
      if (!isComponentFile(file) && !isCommandFile(file) && !isHelmTemplate(file)) continue;
      let text: string;
      try {
        text = files.read(file);
      } catch (error) {
        failures.push({ path: file, error: String(error).slice(0, 160) });
        continue;
      }
      if (text.length > 1_000_000) continue;
      if (isComponentFile(file)) {
        try {
          const html = parse<SyntaxKinds>({ path: file, text }, { language: "html" }).root();
          const blocks = extractScriptBlocks(html);
          if (blocks.length) {
            const libraries = librariesFor(listing.manifests, file);
            for (const block of blocks) {
              const root = parse<SyntaxKinds>({ path: file, text: block.source }, { language: block.language }).root();
              uses.push(...matchScript(root, libraries, { file, start: block.start }));
            }
          }
        } catch (error) {
          failures.push({ path: file, error: String(error).slice(0, 160) });
        }
      }
      if (isCommandFile(file)) commands.push(...commandUses(file, text));
      if (isHelmTemplate(file)) commands.push(...helmUses(file, text));
    }
    return { uses, commands, failures };
  });

  const tests = !fullTestScan && scriptGlobs.length
    ? await step("3g · JavaScript and TypeScript tests: direct calls, syntax only",
        forEachFile({ include: scriptGlobs, exclude }, (file) => {
          if (!isTestPath(file.path)) return;
          const root = parse<SyntaxKinds>(file, { language: jsLanguage(file.path) }).root();
          return { file: file.path, uses: matchScript(root, librariesFor(listing.manifests, file.path), { file: file.path, lineOffset: 1 }) };
        }),
      )
    : { outputs: [] as { file: string; uses: ReturnType<typeof matchScript> }[], failures: [] as { path: string; error: string }[] };

  const output = await step("4 · Rust entry-point reach; assemble the inventory, observations and coverage", () => {
    const inventory = cryptoInventory();
    const scan = scanCrypto();
    const notCovered = { ...(rustGlobs.length ? NOT_COVERED : { ...NOT_COVERED, rs: "Rust" }) };
    if (pyGlobs.length) delete notCovered.py;
    const enrichedRust = rust.outputs.map((scan) => ({ ...scan, probes: { ...scan.probes }, uses: scan.uses.map((use) => ({ ...use })) }));
    enrichRustTraitCallers(enrichedRust);
    const rustScans = scopedRustScans(enrichedRust);
    attachRustReach(rustScans);
    const assembled = inventory.assemble({
      scanner: scan.scanner,
      scope,
      params: { include, ts: tsGlobs, tsx: tsxGlobs, js: jsGlobs, rust: rustGlobs, walk: walkRoots, py: pyGlobs },
      listing: { all: listing.all, found: listing.found },
      text: { ...text, outputs: withoutReplacedCommands(text.outputs) },
      typescript: { outputs: scripts.outputs.filter((output) => output.language === "typescript"), failures: scripts.failures.filter((failure) => /\.[cm]?ts$/.test(failure.path)) },
      tsx: { outputs: scripts.outputs.filter((output) => output.language === "tsx"), failures: scripts.failures.filter((failure) => /\.tsx$/.test(failure.path)) },
      javascript: { outputs: scripts.outputs.filter((output) => output.language === "javascript"), failures: scripts.failures.filter((failure) => !/\.([cm]?ts|tsx)$/.test(failure.path)) },
      rust: { ...rust, outputs: rustScans },
      ignoredDir: IGNORED_DIR,
      secretOrKey: (path) => scan.isSecretFile(path) || scan.isKeyFile(path),
      notCovered,
      notRead: NOT_READ_SOURCE,
      notRun: tests.outputs.length || tests.failures.length ? [...NOT_RUN, TEST_SCAN_LIMIT] : NOT_RUN,
    });
    mergeObservations(assembled, extra);
    mergeObservations(assembled, { uses: tests.outputs.flatMap((test) => test.uses), commands: [] });
    if (extra.failures.length) (assembled.coverage as { failures: Record<string, readonly { path: string; error: string }[]> }).failures.embedded = extra.failures;
    if (tests.failures.length) (assembled.coverage.failures as { jsTests?: unknown }).jsTests = tests.failures;
    const jsFiles = scripts.outputs.map((item) => item.file);
    const rustFiles = rust.outputs.map((item) => item.file);
    const pyFiles = python.outputs.map((item) => item.file);
    const pyUses = python.outputs.flatMap((item) => item.uses as Use[]);
    // Inventory builds the reach lookup tally before merging the Python pass.
    const reachCoverage = assembled.coverage.graph["callGraph.callers + entryPoints (reach)"]!;
    for (const use of pyUses) {
      const reach = use.reach;
      if (use.proposed === "out_of_scope" || !reach || reach.status === "top-level") continue;
      const status = reach.status !== "test-only" && reach.entries.length ? `${reach.status}+entry-point` : reach.status;
      reachCoverage[status] = (reachCoverage[status] ?? 0) + 1;
    }
    assembled.observations.uses = [...assembled.observations.uses, ...pyUses].sort((a, b) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1));
    const used = new Set(assembled.coverage.models.used);
    for (const item of python.outputs) for (const name of item.models) used.add(name);
    assembled.coverage.models.used = [...used].sort();
    for (const entry of python.outputs.flatMap((item) => item.notInApiTable)) {
      const found = assembled.coverage.models.notInApiTable.find((row) => row.api === entry.api);
      if (found) {
        found.count += 1;
        if (found.sample.length < 5) found.sample.push({ file: entry.file, line: entry.line });
      } else assembled.coverage.models.notInApiTable.push({ api: entry.api, count: 1, sample: [{ file: entry.file, line: entry.line }] });
    }
    assembled.coverage.models.notInApiTable.sort((a, b) => (a.api < b.api ? -1 : a.api > b.api ? 1 : 0));
    (assembled.coverage.files.withSemanticFacts as { python?: number }).python = python.outputs.length;
    if (python.failures.length) (assembled.coverage.failures as { python?: unknown }).python = python.failures;
    (assembled.coverage as { languages?: unknown }).languages = languageCoverage({
      files: listing.all.filter((file) => !IGNORED_DIR.test(file)),
      read: text.outputs.map((item) => item.file),
      semantic: [...jsFiles, ...rustFiles, ...pyFiles],
      syntactic: tests.outputs.map((item) => item.file),
      candidates: text.outputs.flatMap((item) => item.candidates),
      jsSemantic: scriptGlobs.length > 0,
      rustSemantic: rustGlobs.length > 0,
      pythonSemantic: pyGlobs.length > 0,
    });
    // Call sites of local wrappers. The report counts these instead of the library call inside.
    (assembled as { wrappers?: unknown }).wrappers = scripts.outputs.flatMap((item) => (item as { wrappers?: unknown[] }).wrappers ?? []);
    return assembled;
  });

  const review: ReviewLoad = await step(`5 · Read the optional review file (${reviewPath}) that rates code-determined findings`, () => {
    if (p.reviewJson !== undefined) {
      if (typeof p.reviewJson !== "string") return { source: "--param reviewJson", data: p.reviewJson, error: null };
      try {
        return { source: "--param reviewJson", data: JSON.parse(p.reviewJson), error: null };
      } catch (error) {
        return { source: "--param reviewJson", data: null, error: `not JSON: ${String(error).slice(0, 120)}` };
      }
    }
    const scan = scanCrypto();
    if (scan.isSecretFile(reviewPath) || scan.isKeyFile(reviewPath)) return { source: reviewPath, data: null, error: "refused: named like a key or secret file" };
    if (!files.exists(reviewPath)) return { source: p.review === undefined ? null : reviewPath, data: null, error: p.review === undefined ? null : "not found" };
    try {
      return { source: reviewPath, data: JSON.parse(files.read(reviewPath)), error: null };
    } catch (error) {
      return { source: reviewPath, data: null, error: `not JSON: ${String(error).slice(0, 120)}` };
    }
  });

  // JSON.parse is `any`, and a 2.1 function step treats `any` as a promise and records null. Name the result.
  type ReportStep = {
    files: Record<string, string>;
    counts: ReturnType<typeof buildReport>["counts"];
    lines: string[];
    summary: ReturnType<typeof buildReport>["summary"];
    findings: ReturnType<typeof buildReport>["view"];
    factory: { findings: unknown; coverageLedger: unknown; cbom: unknown };
  };
  const report = await step("6 · Findings, coverage ledger, CBOM and reach per finding", (): ReportStep => {
    const overlay = reviewOverlay(review, scope.unit);
    const done = cryptoInventory().finalize(output, { review: overlay, ...(asOf ? { asOf } : {}) });
    annotateSyntactic(done.findings, extra.uses);
    annotateSyntactic(done.findings, tests.outputs.flatMap((test) => test.uses), "syntactic match in a JS/TS test (direct call, no semantic resolution):");
    const built = buildReport({ output, done, review, overlay, asOf });
    return JSON.parse(JSON.stringify({ files: built.files, counts: built.counts, lines: built.lines, summary: built.summary, findings: built.view, factory: { findings: done.findings, coverageLedger: done.ledger, cbom: done.cbom } }));
  });

  // 1.0.1: a file `.gitignore` hides cannot be rewritten. Say so, instead of leaving a stale report.
  // Only paths under pqc-report/ are written: missing ones are created, changed ones replaced.
  const write = await step(`7 · Create missing files in ${REPORT_DIR}/`, () => {
    const wanted = report.files as Record<string, string>;
    const gitignore = files.exists(".gitignore") ? files.read(".gitignore") : "";
    const visible = Object.keys(wanted).filter((path) => !gitignoreHides(gitignore, path));
    const onDisk: Record<string, string | null> = {};
    for (const path of Object.keys(wanted)) onDisk[path] = files.exists(path) ? files.read(path) : null;
    const stale = staleReportFiles({ wanted, onDisk, visible });
    if (stale.length) throw new Error(gitignoreFailMessage(stale));
    const changes = [];
    const created: string[] = [];
    const changed: string[] = [];
    for (const [path, text] of Object.entries(wanted)) {
      if (onDisk[path] === null) {
        changes.push(createFile(path, text));
        created.push(path);
      } else if (onDisk[path] !== text) changed.push(path);
    }
    if (changes.length) commitChanges(changes);
    return { created, changed };
  });
  if (write.changed.length) {
    const updated = await step(`7b · Update existing files in ${REPORT_DIR}/`,
      forEachFile({ include: write.changed }, (file) => {
        if (!write.changed.includes(file.path)) return;
        file.write(report.files[file.path]!);
        return file.path;
      }),
    );
    const missing = write.changed.filter((path) => !updated.outputs.includes(path));
    if (updated.failures.length) throw new Error(`could not update ${REPORT_DIR}/: ${updated.failures.map(({ path, error }) => `${path}: ${error}`).join("; ")}`);
    if (missing.length) throw new Error(gitignoreFailMessage(missing));
  }
  const written = Object.keys(report.files).filter((path) => write.created.includes(path) || write.changed.includes(path));

  for (const line of report.lines as string[]) console.log(line);
  return full ? { ...output, report: { summary: report.summary, findings: report.findings, written }, formats: report.factory } : report.counts;
}
