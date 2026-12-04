import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { forEachFile, step } from "codemod/workflow";
import { asn1Js } from "@codemod-models/asn1-js-5";
import { awsLcRs } from "@codemod-models/aws-lc-rs-1";
import { awsSdk } from "@codemod-models/aws-sdk-2";
import { awsSdkClientKms } from "@codemod-models/aws-sdk-client-kms-3";
import { awsSdkClientSecretsManager } from "@codemod-models/aws-sdk-client-secrets-manager-3";
import { azureKeyvaultKeys } from "@codemod-models/azure-keyvault-keys-4";
import { azureKeyvaultSecrets } from "@codemod-models/azure-keyvault-secrets-4";
import { cryptoCli } from "@codemod-models/crypto-cli-1";
import { cryptoInventory, type JsFile, type RustFileScan, type RustReexport } from "@codemod-models/crypto-inventory-1";
import { curve25519Dalek } from "@codemod-models/curve25519-dalek-4";
import { ecdsaSigFormatter } from "@codemod-models/ecdsa-sig-formatter-1";
import { googleAuthLibrary } from "@codemod-models/google-auth-library-11";
import { googleCloudKms } from "@codemod-models/google-cloud-kms-6";
import { googleCloudSecretManager } from "@codemod-models/google-cloud-secret-manager-8";
import { hyperRustls } from "@codemod-models/hyper-rustls-0.27";
import { jose } from "@codemod-models/jose-6";
import { jsonwebtoken } from "@codemod-models/jsonwebtoken-9";
import { jwa } from "@codemod-models/jwa-2";
import { jws } from "@codemod-models/jws-4";
import { nobleCurves } from "@codemod-models/noble-curves-2";
import { node } from "@codemod-models/nodejs-24";
import { nodeForge } from "@codemod-models/node-forge-1";
import { nodeVault } from "@codemod-models/node-vault-0.13";
import { pkcs8 } from "@codemod-models/pkcs8-0.10";
import { ring } from "@codemod-models/ring-0.17";
import { rustls } from "@codemod-models/rustls-0.23";
import { rustlsWebpki } from "@codemod-models/rustls-webpki-0.103";
import { scanCrypto } from "@codemod-models/scan-crypto-1";
import { type JsLanguage, type LibrarySecurity, securityFacts } from "@codemod-models/security-facts-1";
import { signature } from "@codemod-models/signature-2";
import { spki } from "@codemod-models/spki-0.7";
import { tokioRustls } from "@codemod-models/tokio-rustls-0.26";
import { tweetnacl } from "@codemod-models/tweetnacl-1";
import { webPlatform } from "@codemod-models/web-platform-1";

type Params = {
  name?: string;
  unit?: string;
  include?: string | string[];
  ts?: string | string[];
  tsx?: string | string[];
  js?: string | string[];
  rust?: string | string[];
  walk?: string | string[];
  /** `true` adds the upstream-schema findings, coverage ledger, CBOM and report to the output. */
  formats?: string | boolean;
};

/** Text files the candidate scan reads. */
const TEXT_GLOBS = [
  "**/*.{js,cjs,mjs,jsx,ts,tsx,mts,cts,py,go,rs,java,kt,rb,php,cs,swift,scala}",
  "**/*.{json,yaml,yml,toml,ini,cfg,conf,properties,xml,tf,hcl,sh,bash,md}",
  "**/{Dockerfile,Cargo.lock,go.sum,Gemfile,Gemfile.lock,Pipfile,sshd_config,ssh_config,nginx.conf,Makefile,makefile,GNUmakefile,justfile,Justfile}",
  "**/*.{mk,zsh,ps1,dockerfile}",
  "**/Dockerfile.*",
];
/** Languages the candidate scan reads but no semantic pass classifies. */
const NOT_COVERED: Record<string, string> = { py: "Python", go: "Go", java: "Java", kt: "Kotlin", rb: "Ruby", php: "PHP", cs: "C#", swift: "Swift", scala: "Scala", jsx: "JSX (JavaScript)" };
/** Source languages the candidate scan does not read at all. */
const NOT_READ_SOURCE: Record<string, string> = { c: "C", h: "C/C++ header", cc: "C++", cpp: "C++", hpp: "C++", m: "Objective-C", mm: "Objective-C++", ex: "Elixir", exs: "Elixir", erl: "Erlang", hs: "Haskell", lua: "Lua", pl: "Perl", dart: "Dart", zig: "Zig", sol: "Solidity", vue: "Vue", svelte: "Svelte", ps1: "PowerShell", sql: "SQL", gradle: "Gradle", tpl: "template", mdx: "MDX", html: "HTML", txt: "text", patch: "patch", lock: "lockfile" };
/** Dependencies, build output and VCS directories. */
const IGNORED_DIR = /(^|\/)(node_modules|\.git|target|dist|build|out|\.next|\.turbo|vendor|coverage|\.venv|venv|__pycache__|\.terraform|\.tox|\.mypy_cache|\.pytest_cache)\//;
/** What this workflow does not run, with the reason. */
const NOT_RUN = [
  "types(\"typescript\") — needs typescript@7 in the target's node_modules; not installed, not used",
  "runtime/live probes — out of scope: code and config only",
];

/**
 * Post-quantum crypto audit: an audit-only public-key inventory of one repository.
 *
 * ```sh
 * codemod workflow run -w workflow.ts --target <repo> --dry-run --no-interactive --format jsonl \
 *   --param name=<repo name> --param unit=repo/<name> \
 *   [--param include='["src/**"]'] [--param ts='[...]'] [--param tsx='[...]'] [--param js='[...]'] [--param rust='[...]']
 * ```
 *
 * Based on Factory-AI/migrate-post-quantum @ 6f636d23 (MIT): its line scanner and pattern file
 * (`scan-crypto-1`) give the candidate locations; the library and crate models' crypto facts,
 * read by `crypto-inventory-1` with Codemod's semantic lookups, say what a call really is. A
 * candidate is a place to read, never a finding. Library coverage is the model set: an import
 * of a library no model covers is listed (`coverage.models.notModeled`), and a call into a
 * modeled library that no fact covers is listed (`coverage.models.notInApiTable`). No network,
 * no AI, nothing written to the target, no key material, no text of the target in the output
 * beyond allow-listed algorithm identifiers.
 */
export default async function pqcAudit({ params }: { params?: Params }) {
  const p = params ?? {};
  const list = (value: string | string[] | undefined, fallback: string[]) => (value === undefined ? fallback : Array.isArray(value) ? value : (() => {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as string[]) : [value];
    } catch {
      return [value];
    }
  })());
  const scope = { kind: "repository", name: p.name ?? "target", unit: p.unit ?? `repo/${(p.name ?? "target").toLowerCase()}` };
  const include = list(p.include, TEXT_GLOBS);
  const tsGlobs = list(p.ts, ["**/*.ts", "**/*.mts", "**/*.cts"]);
  const tsxGlobs = list(p.tsx, ["**/*.tsx"]);
  const jsGlobs = list(p.js, ["**/*.js", "**/*.cjs", "**/*.mjs"]);
  const rustGlobs = list(p.rust, ["**/*.rs"]);
  const walkRoots = list(p.walk, ["."]);
  const formats = p.formats === true || p.formats === "true";

  const listing = await step("1 · File names; secret and key files (names only, not opened)", () => {
    const scan = scanCrypto();
    const names = new Set<string>();
    for (const root of walkRoots) for (const file of files.list(root === "." ? "**/*" : `${root.replace(/\/$/, "")}/**/*`)) names.add(file);
    const all = [...names].sort();
    const found = all.filter((file) => !IGNORED_DIR.test(file) && (scan.isSecretFile(file) || scan.isKeyFile(file))).map((file) => ({ file, reason: scan.isSecretFile(file) ? "secret-file name" : "key-or-certificate file name" }));
    return { found, all, exclude: [...scan.secretGlobs, ...scan.ignoredDirGlobs] };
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
  const scripts = scriptGlobs.length
    ? await step(
        "3 · TypeScript, TSX, JavaScript: library crypto facts by symbols, dataflow, callGraph, entryPoints",
        forEachFile({ include: scriptGlobs, exclude }, async (file): Promise<JsFile | undefined> => {
          const language: JsLanguage = /\.tsx$/.test(file.path) ? "tsx" : /\.[cm]?ts$/.test(file.path) ? "typescript" : "javascript";
          const libraries: LibrarySecurity[] = [
            ...node().security(),
            ...webPlatform().security(),
            ...jose().security(),
            ...jsonwebtoken().security(),
            ...googleAuthLibrary().security(),
            ...jws().security(),
            ...jwa().security(),
            ...ecdsaSigFormatter().security(),
            ...nodeForge().security(),
            ...tweetnacl().security(),
            ...nobleCurves().security(),
            ...asn1Js().security(),
            ...awsSdkClientKms().security(),
            ...awsSdk().security(),
            ...azureKeyvaultKeys().security(),
            ...googleCloudKms().security(),
            ...azureKeyvaultSecrets().security(),
            ...awsSdkClientSecretsManager().security(),
            ...googleCloudSecretManager().security(),
            ...nodeVault().security(),
          ];
          const facts = securityFacts();
          const ctx = facts.context(libraries, language);
          const root = parse(file, { language }).root();
          const scan = await cryptoInventory().scan(root, ctx);
          const notModeled = facts.unmodeled(root, ctx.index);
          if (!scan && !notModeled.length) return undefined;
          return JSON.parse(JSON.stringify({ ...(scan ?? { file: file.path }), language, notModeled })) as JsFile;
        }),
      )
    : { outputs: [] as JsFile[], failures: [] as { path: string; error: string }[] };

  const reexports = rustGlobs.length
    ? (
        await step(
          "3d-pre · Rust: pub use re-exports of modeled crates",
          forEachFile({ include: rustGlobs, exclude, language: "rust" }, (file) => {
            const crates: LibrarySecurity[] = [...rustls().security(), ...rustlsWebpki().security(), ...tokioRustls().security(), ...ring().security(), ...hyperRustls().security(), ...signature().security(), ...spki().security(), ...pkcs8().security(), ...awsLcRs().security(), ...curve25519Dalek().security()];
            return cryptoInventory().rustReexports(parse(file).root(), file.path, crates) ?? undefined;
          }),
        )
      ).outputs
    : ([] as RustReexport[]);
  const rust = rustGlobs.length
    ? await step(
        "3d · Rust: modeled crate uses, header reads (types, symbols, callGraph)",
        forEachFile({ include: rustGlobs, exclude, language: "rust" }, async (file) => {
          const crates: LibrarySecurity[] = [...rustls().security(), ...rustlsWebpki().security(), ...tokioRustls().security(), ...ring().security(), ...hyperRustls().security(), ...signature().security(), ...spki().security(), ...pkcs8().security(), ...awsLcRs().security(), ...curve25519Dalek().security()];
          return (await cryptoInventory().scanRust(parse(file).root(), crates, reexports)) ?? undefined;
        }),
      )
    : { outputs: [] as RustFileScan[], failures: [] as { path: string; error: string }[] };

  return await step("4 · Assemble the inventory, the observations and the coverage", () => {
    const inventory = cryptoInventory();
    const scan = scanCrypto();
    const output = inventory.assemble({
      scanner: scan.scanner,
      scope,
      params: { include, ts: tsGlobs, tsx: tsxGlobs, js: jsGlobs, rust: rustGlobs, walk: walkRoots },
      listing: { all: listing.all, found: listing.found },
      text,
      typescript: { outputs: scripts.outputs.filter((output) => output.language === "typescript"), failures: scripts.failures.filter((failure) => /\.[cm]?ts$/.test(failure.path)) },
      tsx: { outputs: scripts.outputs.filter((output) => output.language === "tsx"), failures: scripts.failures.filter((failure) => /\.tsx$/.test(failure.path)) },
      javascript: { outputs: scripts.outputs.filter((output) => output.language === "javascript"), failures: scripts.failures.filter((failure) => !/\.([cm]?ts|tsx)$/.test(failure.path)) },
      rust,
      ignoredDir: IGNORED_DIR,
      secretOrKey: (path) => scan.isSecretFile(path) || scan.isKeyFile(path),
      notCovered: rustGlobs.length ? NOT_COVERED : { ...NOT_COVERED, rs: "Rust" },
      notRead: NOT_READ_SOURCE,
      notRun: NOT_RUN,
    });
    if (!formats) return output;
    const done = inventory.finalize(output);
    return { ...output, formats: { findings: done.findings, coverageLedger: done.ledger, cbom: done.cbom, report: done.report } };
  });
}
