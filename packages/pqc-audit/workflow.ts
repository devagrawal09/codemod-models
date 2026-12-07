import { authkitNextjs } from "@codemod-models/authkit-nextjs-4";
import { awsLcRs } from "@codemod-models/aws-lc-rs-1";
import { awsSdk } from "@codemod-models/aws-sdk-2";
import { awsSdkClientKms } from "@codemod-models/aws-sdk-client-kms-3";
import { awsSdkClientSecretsManager } from "@codemod-models/aws-sdk-client-secrets-manager-3";
import { azureKeyvaultKeys } from "@codemod-models/azure-keyvault-keys-4";
import { azureKeyvaultSecrets } from "@codemod-models/azure-keyvault-secrets-4";
import { cryptoJs } from "@codemod-models/crypto-js-4";
import { curve25519Dalek } from "@codemod-models/curve25519-dalek-4";
import { ecdsa } from "@codemod-models/ecdsa-0.17";
import { ed25519Dalek } from "@codemod-models/ed25519-dalek-3";
import { elliptic } from "@codemod-models/elliptic-6";
import { ellipticCurve } from "@codemod-models/elliptic-curve-0.14";
import { ethers } from "@codemod-models/ethers-6";
import { expressJwt } from "@codemod-models/express-jwt-8";
import { googleAuthLibrary as googleAuthLibrary10 } from "@codemod-models/google-auth-library-10";
import { googleAuthLibrary as googleAuthLibrary11 } from "@codemod-models/google-auth-library-11";
import { googleCloudKms as googleCloudKms5 } from "@codemod-models/google-cloud-kms-5";
import { googleCloudKms as googleCloudKms6 } from "@codemod-models/google-cloud-kms-6";
import { googleCloudSecretManager as googleCloudSecretManager6 } from "@codemod-models/google-cloud-secret-manager-6";
import { googleCloudSecretManager as googleCloudSecretManager8 } from "@codemod-models/google-cloud-secret-manager-8";
import { hyperRustls } from "@codemod-models/hyper-rustls-0.27";
import { jose } from "@codemod-models/jose-6";
import { jsonwebtoken } from "@codemod-models/jsonwebtoken-9";
import { jsonwebtokenCrate } from "@codemod-models/jsonwebtoken-crate-12";
import { jsrsasign } from "@codemod-models/jsrsasign-11";
import { jwksRsa as jwksRsa3 } from "@codemod-models/jwks-rsa-3";
import { jwksRsa as jwksRsa4 } from "@codemod-models/jwks-rsa-4";
import { jws } from "@codemod-models/jws-4";
import { jwtDecode } from "@codemod-models/jwt-decode-4";
import { k256 } from "@codemod-models/k256-0.14";
import { ldap3 } from "@codemod-models/ldap3-0.12";
import { lettre } from "@codemod-models/lettre-0.11";
import { libsodiumWrappers as libsodiumWrappers0_7 } from "@codemod-models/libsodium-wrappers-0.7";
import { libsodiumWrappers as libsodiumWrappers0_8 } from "@codemod-models/libsodium-wrappers-0.8";
import { mlDsa } from "@codemod-models/ml-dsa-0.1";
import { mlKem } from "@codemod-models/ml-kem-0.3";
import { nativeTls } from "@codemod-models/native-tls-0.2";
import { nestjsJwt as nestjsJwt11 } from "@codemod-models/nestjs-jwt-11";
import { nestjsJwt as nestjsJwt12 } from "@codemod-models/nestjs-jwt-12";
import { nobleCurves as nobleCurves1 } from "@codemod-models/noble-curves-1";
import { nobleCurves as nobleCurves2 } from "@codemod-models/noble-curves-2";
import { nobleEd25519 } from "@codemod-models/noble-ed25519-3";
import { noblePostQuantum as noblePostQuantum0_5 } from "@codemod-models/noble-post-quantum-0.5";
import { noblePostQuantum as noblePostQuantum0_7 } from "@codemod-models/noble-post-quantum-0.7";
import { nodeForge } from "@codemod-models/node-forge-1";
import { nodeJose } from "@codemod-models/node-jose-2";
import { nodeRsa as nodeRsa1 } from "@codemod-models/node-rsa-1";
import { nodeRsa as nodeRsa2 } from "@codemod-models/node-rsa-2";
import { nodeVault as nodeVault0_10 } from "@codemod-models/node-vault-0.10";
import { nodeVault as nodeVault0_13 } from "@codemod-models/node-vault-0.13";
import { oauth2 } from "@codemod-models/oauth2-5";
import { oauth4webapi } from "@codemod-models/oauth4webapi-3";
import { opaqueKe } from "@codemod-models/opaque-ke-4";
import { pem } from "@codemod-models/pem-3";
import { openidClient } from "@codemod-models/openid-client-6";
import { openidconnect } from "@codemod-models/openidconnect-4";
import { openpgp } from "@codemod-models/openpgp-6";
import { openssl } from "@codemod-models/openssl-0.10";
import { p256 } from "@codemod-models/p256-0.14";
import { p384 } from "@codemod-models/p384-0.14";
import { passportJwt } from "@codemod-models/passport-jwt-4";
import { peculiarX509 as peculiarX509_1 } from "@codemod-models/peculiar-x509-1";
import { peculiarX509 as peculiarX509_3 } from "@codemod-models/peculiar-x509-3";
import { pkcs8 } from "@codemod-models/pkcs8-0.10";
import { rcgen } from "@codemod-models/rcgen-0.14";
import { ring } from "@codemod-models/ring-0.17";
import { rsa } from "@codemod-models/rsa-0.10";
import { russh } from "@codemod-models/russh-0.66";
import { rustls } from "@codemod-models/rustls-0.23";
import { rustlsPemfile } from "@codemod-models/rustls-pemfile-2";
import { rustlsWebpki } from "@codemod-models/rustls-webpki-0.103";
import { secp256k1 as secp256k1_4 } from "@codemod-models/secp256k1-4";
import { secp256k1 as secp256k1_5 } from "@codemod-models/secp256k1-5";
import { selfsigned as selfsigned2 } from "@codemod-models/selfsigned-2";
import { selfsigned as selfsigned5 } from "@codemod-models/selfsigned-5";
import { signature } from "@codemod-models/signature-2";
import { simplewebauthnServer as simplewebauthnServer13 } from "@codemod-models/simplewebauthn-server-13";
import { simplewebauthnServer as simplewebauthnServer14 } from "@codemod-models/simplewebauthn-server-14";
import { solanaWeb3 } from "@codemod-models/solana-web3.js-3";
import { spki } from "@codemod-models/spki-0.7";
import { ssh2 } from "@codemod-models/ssh2-1";
import { sshpk } from "@codemod-models/sshpk-1";
import { tokioNativeTls } from "@codemod-models/tokio-native-tls-0.3";
import { tokioRustls } from "@codemod-models/tokio-rustls-0.26";
import { tweetnacl as tweetnacl0_14 } from "@codemod-models/tweetnacl-0.14";
import { tweetnacl as tweetnacl1 } from "@codemod-models/tweetnacl-1";
import { vaultrs } from "@codemod-models/vaultrs-0.8";
import { viem } from "@codemod-models/viem-2";
import { wasefire } from "@codemod-models/wasefire-0.8";
import { webPush as webPush3 } from "@codemod-models/web-push-3";
import { webPush as webPush4 } from "@codemod-models/web-push-4";
import { webauthnRs } from "@codemod-models/webauthn-rs-0.6";
import { webrtc } from "@codemod-models/webrtc-0.21";
import { x25519Dalek } from "@codemod-models/x25519-dalek-3";
import { x509Cert } from "@codemod-models/x509-cert-0.3";
import { x509Parser } from "@codemod-models/x509-parser-0.18";
import { xmlCrypto } from "@codemod-models/xml-crypto-6";
import { parse } from "codemod/ast-grep";
import { createFile, deleteFile, files } from "codemod/files";
import { commitChanges, forEachFile, step, type WorkflowContext } from "codemod/workflow";
import { cryptoCli } from "@codemod-models/crypto-cli-1";
import { cryptoInventory, type EntryAt, type JsFile, type RustFileScan, type RustReexport, type Use } from "@codemod-models/crypto-inventory-1";
import { express as express4 } from "@codemod-models/express-4";
import { express as express5 } from "@codemod-models/express-5";
import { hono } from "@codemod-models/hono-4";
import { next } from "@codemod-models/next-16";
import { node } from "@codemod-models/node-24";
import { scanCrypto } from "@codemod-models/scan-crypto-1";
import { type FrameworkSecurity, type JsLanguage, type LibrarySecurity, type Manifest, securityFacts } from "@codemod-models/security-facts-1";
import { webPlatform } from "@codemod-models/web-platform-1";
import { commandUses, isCommandFile, withoutReplacedCommands } from "./src/commands.ts";
import { helmUses, isHelmTemplate } from "./src/helm.ts";
import { annotateSyntactic, extractScriptBlocks, isComponentFile, librariesFor, matchScript, mergeObservations } from "./src/embedded-scripts.ts";
import { REPORT_DIR, REVIEW_FILE, type ReviewLoad, buildReport, gitignoreFailMessage, gitignoreHides, languageCoverage, nameOf, reviewOverlay, staleReportFiles, unitOf } from "./src/report.ts";
import { wrapperSites } from "./src/wrappers.ts";
import { pyModels } from "./src/py-models.ts";
import { scanPython } from "./src/python-scan.ts";
import { applyJsReceivers } from "./src/receiver-scan.ts";
import { enrichRust } from "./src/rust-scan.ts";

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
/** What this workflow does not run, with the reason. */
const NOT_RUN = [
  "types(\"typescript\") — tried for a method receiver; if the target has no typescript@7, symbols().definition and the annotation stand in, and an unresolved receiver is left as it was",
  "runtime/live probes — out of scope: code and config only",
  "Svelte and Vue script blocks are parsed with the TypeScript grammar and matched on literal arguments; they are not in the semantic index (coverage: syntactic)",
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
 * the call graph when it answers, otherwise unknown. `<script>` blocks in `.svelte` and `.vue` are parsed with the TypeScript grammar and matched on literal arguments (coverage: syntactic, not in the semantic index). `openssl` and `ssh-keygen` in shell scripts, Dockerfile `RUN`, Makefiles and CI `run:` steps, keyless `cosign sign` and signing `uses:` steps, and Sprig calls in Helm `templates/*.yaml` and `templates/*.tpl` are findings with `evidence_level` `command`. No network, no AI,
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
  // Reach only: where the frameworks call in. A handler function's place (file, first line) marks
  // it as an entry point when a finding's callers are walked; it changes no verdict.
  const entries: EntryAt[] = scriptGlobs.length
    ? (
        await step(
          "3-pre · Framework entry points: Express, Hono and Next.js route handlers and server actions (for reach)",
          forEachFile({ include: scriptGlobs, exclude }, (file) => {
            const language: JsLanguage = /\.tsx$/.test(file.path) ? "tsx" : /\.[cm]?ts$/.test(file.path) ? "typescript" : "javascript";
            const versions = securityFacts().declaredFor(listing.manifests, file.path);
            const express = securityFacts().modeledMajor(versions.express, ["4", "5"]) === "4" ? express4({ checkVersion: false, inferApps: true }) : express5({ checkVersion: false, inferApps: true });
            const frameworks: FrameworkSecurity[] = [express.security(), hono({ checkVersion: false }).security(), next({ checkVersion: false }).security()];
            const root = parse(file, { language }).root();
            const { loc } = securityFacts().syntax;
            const found: EntryAt[] = [];
            for (const framework of frameworks) for (const hit of framework.entryPoints(root)) if (hit.fn) found.push({ ...loc(hit.fn), kind: hit.kind, label: hit.label });
            return found.length ? found : undefined;
          }),
        )
      ).outputs.flat()
    : [];

  const scripts = scriptGlobs.length
    ? await step(
        "3 · TypeScript, TSX, JavaScript: library crypto facts by symbols, dataflow, callGraph, entryPoints",
        forEachFile({ include: scriptGlobs, exclude }, async (file): Promise<JsFile | undefined> => {
          const language: JsLanguage = /\.tsx$/.test(file.path) ? "tsx" : /\.[cm]?ts$/.test(file.path) ? "typescript" : "javascript";
          const versions = securityFacts().declaredFor(listing.manifests, file.path);
          const major = securityFacts().modeledMajor;
          const libraries: LibrarySecurity[] = [
            ...node().security(),
            ...webPlatform().security(),
            ...jsonwebtoken().security(),
            ...jose().security(),
            ...cryptoJs().security(),
            ...(major(versions["tweetnacl"], ["0.14", "1"], "0.14") === "0.14" ? tweetnacl0_14() : tweetnacl1()).security(),
            ...(major(versions["google-auth-library"], ["10", "11"], "10") === "10" ? googleAuthLibrary10() : googleAuthLibrary11()).security(),
            ...jwtDecode().security(),
            ...(major(versions["@noble/curves"], ["1", "2"], "1") === "1" ? nobleCurves1() : nobleCurves2()).security(),
            ...nodeForge().security(),
            ...viem().security(),
            ...ethers().security(),
            ...jws().security(),
            ...(major(versions["secp256k1"], ["4", "5"], "4") === "4" ? secp256k1_4() : secp256k1_5()).security(),
            ...nobleEd25519().security(),
            ...(major(versions["@nestjs/jwt"], ["11", "12"], "11") === "11" ? nestjsJwt11() : nestjsJwt12()).security(),
            ...(major(versions["web-push"], ["3", "4"], "3") === "3" ? webPush3() : webPush4()).security(),
            ...elliptic().security(),
            ...ssh2().security(),
            ...(major(versions["jwks-rsa"], ["3", "4"], "3") === "3" ? jwksRsa3() : jwksRsa4()).security(),
            ...openidClient().security(),
            ...(major(versions["selfsigned"], ["2", "5"], "2") === "2" ? selfsigned2() : selfsigned5()).security(),
            ...(major(versions["@noble/post-quantum"], ["0.5", "0.7"], "0.5") === "0.5" ? noblePostQuantum0_5() : noblePostQuantum0_7()).security(),
            ...xmlCrypto().security(),
            ...nodeJose().security(),
            ...openpgp().security(),
            ...jsrsasign().security(),
            ...sshpk().security(),
            ...(major(versions["node-rsa"], ["1", "2"], "1") === "1" ? nodeRsa1() : nodeRsa2()).security(),
            ...(major(versions["libsodium-wrappers"], ["0.7", "0.8"], "0.7") === "0.7" ? libsodiumWrappers0_7() : libsodiumWrappers0_8()).security(),
            ...(major(versions["@simplewebauthn/server"], ["13", "14"], "13") === "13" ? simplewebauthnServer13() : simplewebauthnServer14()).security(),
            ...(major(versions["@peculiar/x509"], ["1", "3"], "1") === "1" ? peculiarX509_1() : peculiarX509_3()).security(),
            ...awsSdk().security(),
            ...awsSdkClientSecretsManager().security(),
            ...awsSdkClientKms().security(),
            ...(major(versions["@google-cloud/secret-manager"], ["6", "8"], "6") === "6" ? googleCloudSecretManager6() : googleCloudSecretManager8()).security(),
            ...azureKeyvaultSecrets().security(),
            ...(major(versions["node-vault"], ["0.10", "0.13"], "0.10") === "0.10" ? nodeVault0_10() : nodeVault0_13()).security(),
            ...azureKeyvaultKeys().security(),
            ...(major(versions["@google-cloud/kms"], ["5", "6"], "5") === "5" ? googleCloudKms5() : googleCloudKms6()).security(),
            ...authkitNextjs().security(), ...expressJwt().security(), ...oauth4webapi().security(), ...passportJwt().security(), ...solanaWeb3().security(),
          ];
          const facts = securityFacts();
          const ctx = facts.context(libraries, language);
          const root = parse(file, { language }).root();
          let scan = await cryptoInventory().scan(root, ctx, { entries });
          if (scan) {
            // key.sign() / x.encrypt() on a class of this repository is not a lookalike. A modeled type stays.
            try {
              await applyJsReceivers(root, scan, libraries, language);
            } catch {
              // Unresolved: the inventory's lookalikes stand.
            }
            const kept = scan.uses.length + scan.headers.length + scan.lookalikes.length + scan.markers.length + scan.notInApiTable.length;
            if (!kept) scan = null;
          }
          const notModeled = facts.unmodeled(root, ctx.index);
          // A file that only calls a local wrapper has no modeled import. Its call sites are still findings.
          const wrappers = await wrapperSites(root, ctx, scan?.uses ?? []);
          if (!scan && !notModeled.length && !wrappers.length) return undefined;
          return JSON.parse(JSON.stringify({ ...(scan ?? { file: file.path, uses: [] }), language, notModeled, wrappers })) as JsFile;
        }),
      )
    : { outputs: [] as JsFile[], failures: [] as { path: string; error: string }[] };

  const reexports = rustGlobs.length
    ? (
        await step(
          "3d-pre · Rust: pub use re-exports of modeled crates",
          forEachFile({ include: rustGlobs, exclude, language: "rust" }, (file) => {
            const crates: LibrarySecurity[] = [...rustls().security(), ...tokioRustls().security(), ...ring().security(), ...ed25519Dalek().security(), ...hyperRustls().security(), ...openssl().security(), ...rcgen().security(), ...jsonwebtokenCrate().security(), ...p256().security(), ...rustlsPemfile().security(), ...awsLcRs().security(), ...curve25519Dalek().security(), ...k256().security(), ...mlDsa().security(), ...mlKem().security(), ...nativeTls().security(), ...opaqueKe().security(), ...pem().security(), ...p384().security(), ...rsa().security(), ...russh().security(), ...webauthnRs().security(), ...x25519Dalek().security(), ...x509Parser().security(), ...wasefire().security(), ...ecdsa().security(), ...ellipticCurve().security(), ...ldap3().security(), ...lettre().security(), ...oauth2().security(), ...openidconnect().security(), ...tokioNativeTls().security(), ...vaultrs().security(), ...webrtc().security(), ...x509Cert().security(), ...pkcs8().security(), ...rustlsWebpki().security(), ...signature().security(), ...spki().security()];
            const versions = cryptoInventory().crateVersions(file.path, (path) => { try { return files.exists(path) ? files.read(path) : null; } catch { return null; } });
            return cryptoInventory().rustReexports(parse(file).root(), file.path, crates, versions) ?? undefined;
          }),
        )
      ).outputs
    : ([] as RustReexport[]);
  const rust = rustGlobs.length
    ? await step(
        "3d · Rust: modeled crate uses, header reads (types, symbols, callGraph)",
        forEachFile({ include: rustGlobs, exclude, language: "rust" }, async (file) => {
          const crates: LibrarySecurity[] = [...rustls().security(), ...tokioRustls().security(), ...ring().security(), ...ed25519Dalek().security(), ...hyperRustls().security(), ...openssl().security(), ...rcgen().security(), ...jsonwebtokenCrate().security(), ...p256().security(), ...rustlsPemfile().security(), ...awsLcRs().security(), ...curve25519Dalek().security(), ...k256().security(), ...mlDsa().security(), ...mlKem().security(), ...nativeTls().security(), ...opaqueKe().security(), ...pem().security(), ...p384().security(), ...rsa().security(), ...russh().security(), ...webauthnRs().security(), ...x25519Dalek().security(), ...x509Parser().security(), ...wasefire().security(), ...ecdsa().security(), ...ellipticCurve().security(), ...ldap3().security(), ...lettre().security(), ...oauth2().security(), ...openidconnect().security(), ...tokioNativeTls().security(), ...vaultrs().security(), ...webrtc().security(), ...x509Cert().security(), ...pkcs8().security(), ...rustlsWebpki().security(), ...signature().security(), ...spki().security()];
          const versions = cryptoInventory().crateVersions(file.path, (path) => { try { return files.exists(path) ? files.read(path) : null; } catch { return null; } });
          const root = parse(file).root();
          const scan = await cryptoInventory().scanRust(root, crates, reexports, versions);
          // Curve on a wrapper type, Shared::new / shared as key-agreement, public / export as key-export.
          return (await enrichRust(root, scan, file.text, crates, file.path)) ?? undefined;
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

  // Svelte/Vue are not in the semantic index: parse each <script> with the TypeScript grammar and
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
        for (const block of extractScriptBlocks(text)) {
          try {
            const root = parse({ path: file, text: block.source }, { language: "typescript" }).root();
            uses.push(...matchScript(root as never, librariesFor(listing.manifests, file), { file, lineOffset: block.line }));
          } catch (error) {
            failures.push({ path: file, error: String(error).slice(0, 160) });
          }
        }
      }
      if (isCommandFile(file)) commands.push(...commandUses(file, text));
      if (isHelmTemplate(file)) commands.push(...helmUses(file, text));
    }
    return { uses, commands, failures };
  });

  const output = await step("4 · Assemble the inventory, the observations and the coverage", () => {
    const inventory = cryptoInventory();
    const scan = scanCrypto();
    const notCovered = { ...(rustGlobs.length ? NOT_COVERED : { ...NOT_COVERED, rs: "Rust" }) };
    if (pyGlobs.length) delete notCovered.py;
    const assembled = inventory.assemble({
      scanner: scan.scanner,
      scope,
      params: { include, ts: tsGlobs, tsx: tsxGlobs, js: jsGlobs, rust: rustGlobs, walk: walkRoots, py: pyGlobs },
      listing: { all: listing.all, found: listing.found },
      text: { ...text, outputs: withoutReplacedCommands(text.outputs) },
      typescript: { outputs: scripts.outputs.filter((output) => output.language === "typescript"), failures: scripts.failures.filter((failure) => /\.[cm]?ts$/.test(failure.path)) },
      tsx: { outputs: scripts.outputs.filter((output) => output.language === "tsx"), failures: scripts.failures.filter((failure) => /\.tsx$/.test(failure.path)) },
      javascript: { outputs: scripts.outputs.filter((output) => output.language === "javascript"), failures: scripts.failures.filter((failure) => !/\.([cm]?ts|tsx)$/.test(failure.path)) },
      rust,
      ignoredDir: IGNORED_DIR,
      secretOrKey: (path) => scan.isSecretFile(path) || scan.isKeyFile(path),
      notCovered,
      notRead: NOT_READ_SOURCE,
      notRun: NOT_RUN,
    });
    mergeObservations(assembled, extra);
    if (extra.failures.length) (assembled.coverage as { failures: Record<string, readonly { path: string; error: string }[]> }).failures.embedded = extra.failures;
    const jsFiles = scripts.outputs.map((item) => item.file);
    const rustFiles = rust.outputs.map((item) => item.file);
    const pyFiles = python.outputs.map((item) => item.file);
    const pyUses = python.outputs.flatMap((item) => item.uses as Use[]);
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
    const built = buildReport({ output, done, review, overlay, asOf });
    return JSON.parse(JSON.stringify({ files: built.files, counts: built.counts, lines: built.lines, summary: built.summary, findings: built.view, factory: { findings: done.findings, coverageLedger: done.ledger, cbom: done.cbom } }));
  });

  // 1.0.1: a file `.gitignore` hides cannot be rewritten. Say so, instead of leaving a stale report.
  // Only paths under pqc-report/ are written: missing ones are created, changed ones replaced.
  const written = await step(`7 · Write ${REPORT_DIR}/`, () => {
    const wanted = report.files as Record<string, string>;
    const gitignore = files.exists(".gitignore") ? files.read(".gitignore") : "";
    const visible = Object.keys(wanted).filter((path) => !gitignoreHides(gitignore, path));
    const onDisk: Record<string, string | null> = {};
    for (const path of Object.keys(wanted)) onDisk[path] = files.exists(path) ? files.read(path) : null;
    const stale = staleReportFiles({ wanted, onDisk, visible });
    if (stale.length) throw new Error(gitignoreFailMessage(stale));
    const changes = [];
    const paths: string[] = [];
    for (const [path, text] of Object.entries(wanted)) {
      if (!files.exists(path)) changes.push(createFile(path, text));
      else if (files.read(path) !== text) changes.push(deleteFile(path), createFile(path, text));
      else continue;
      paths.push(path);
    }
    if (changes.length) commitChanges(changes);
    return { written: paths, unchanged: Object.keys(wanted).length - paths.length };
  });

  for (const line of report.lines as string[]) console.log(line);
  return full ? { ...output, report: { summary: report.summary, findings: report.findings, written: written.written }, formats: report.factory } : report.counts;
}
