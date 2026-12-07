import { awsLcRs } from "@codemod-models/aws-lc-rs-1";
import { awsSdk } from "@codemod-models/aws-sdk-2";
import { awsSdkClientKms } from "@codemod-models/aws-sdk-client-kms-3";
import { awsSdkClientSecretsManager } from "@codemod-models/aws-sdk-client-secrets-manager-3";
import { azureKeyvaultKeys } from "@codemod-models/azure-keyvault-keys-4";
import { azureKeyvaultSecrets } from "@codemod-models/azure-keyvault-secrets-4";
import { cryptoJs } from "@codemod-models/crypto-js-4";
import { curve25519Dalek } from "@codemod-models/curve25519-dalek-4";
import { ed25519Dalek } from "@codemod-models/ed25519-dalek-3";
import { elliptic } from "@codemod-models/elliptic-6";
import { ethers } from "@codemod-models/ethers-6";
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
import { opaqueKe } from "@codemod-models/opaque-ke-4";
import { openidClient } from "@codemod-models/openid-client-6";
import { openpgp } from "@codemod-models/openpgp-6";
import { openssl } from "@codemod-models/openssl-0.10";
import { p256 } from "@codemod-models/p256-0.14";
import { p384 } from "@codemod-models/p384-0.14";
import { peculiarX509 as peculiarX509_1 } from "@codemod-models/peculiar-x509-1";
import { peculiarX509 as peculiarX509_3 } from "@codemod-models/peculiar-x509-3";
import { rcgen } from "@codemod-models/rcgen-0.14";
import { ring } from "@codemod-models/ring-0.17";
import { rsa } from "@codemod-models/rsa-0.10";
import { russh } from "@codemod-models/russh-0.66";
import { rustls } from "@codemod-models/rustls-0.23";
import { rustlsPemfile } from "@codemod-models/rustls-pemfile-2";
import { secp256k1 as secp256k1_4 } from "@codemod-models/secp256k1-4";
import { secp256k1 as secp256k1_5 } from "@codemod-models/secp256k1-5";
import { selfsigned as selfsigned2 } from "@codemod-models/selfsigned-2";
import { selfsigned as selfsigned5 } from "@codemod-models/selfsigned-5";
import { simplewebauthnServer as simplewebauthnServer13 } from "@codemod-models/simplewebauthn-server-13";
import { simplewebauthnServer as simplewebauthnServer14 } from "@codemod-models/simplewebauthn-server-14";
import { ssh2 } from "@codemod-models/ssh2-1";
import { sshpk } from "@codemod-models/sshpk-1";
import { tokioRustls } from "@codemod-models/tokio-rustls-0.26";
import { tweetnacl as tweetnacl0_14 } from "@codemod-models/tweetnacl-0.14";
import { tweetnacl as tweetnacl1 } from "@codemod-models/tweetnacl-1";
import { viem } from "@codemod-models/viem-2";
import { webPush as webPush3 } from "@codemod-models/web-push-3";
import { webPush as webPush4 } from "@codemod-models/web-push-4";
import { webauthnRs } from "@codemod-models/webauthn-rs-0.6";
import { x25519Dalek } from "@codemod-models/x25519-dalek-3";
import { x509Parser } from "@codemod-models/x509-parser-0.18";
import { xmlCrypto } from "@codemod-models/xml-crypto-6";
import { parse } from "codemod/ast-grep";
import { files } from "codemod/files";
import { forEachFile, step } from "codemod/workflow";
import { cryptoCli } from "@codemod-models/crypto-cli-1";
import { cryptoInventory, type JsFile, type RustFileScan, type RustReexport } from "@codemod-models/crypto-inventory-1";
import { node } from "@codemod-models/node-24";
import { scanCrypto } from "@codemod-models/scan-crypto-1";
import { type JsLanguage, type LibrarySecurity, type Manifest, securityFacts } from "@codemod-models/security-facts-1";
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
    const manifests: Manifest[] = [];
    for (const path of all.filter((file) => /(^|\/)package\.json$/.test(file) && !IGNORED_DIR.test(file))) {
      const read = securityFacts().manifest(path, files.read(path));
      if (read) manifests.push(read);
    }
    return { found, all, manifests, exclude: [...scan.secretGlobs, ...scan.ignoredDirGlobs] };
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
            const crates: LibrarySecurity[] = [...rustls().security(), ...tokioRustls().security(), ...ring().security(), ...ed25519Dalek().security(), ...hyperRustls().security(), ...openssl().security(), ...rcgen().security(), ...jsonwebtokenCrate().security(), ...p256().security(), ...rustlsPemfile().security(), ...awsLcRs().security(), ...curve25519Dalek().security(), ...k256().security(), ...mlDsa().security(), ...mlKem().security(), ...nativeTls().security(), ...opaqueKe().security(), ...p384().security(), ...rsa().security(), ...russh().security(), ...webauthnRs().security(), ...x25519Dalek().security(), ...x509Parser().security()];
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
          const crates: LibrarySecurity[] = [...rustls().security(), ...tokioRustls().security(), ...ring().security(), ...ed25519Dalek().security(), ...hyperRustls().security(), ...openssl().security(), ...rcgen().security(), ...jsonwebtokenCrate().security(), ...p256().security(), ...rustlsPemfile().security(), ...awsLcRs().security(), ...curve25519Dalek().security(), ...k256().security(), ...mlDsa().security(), ...mlKem().security(), ...nativeTls().security(), ...opaqueKe().security(), ...p384().security(), ...rsa().security(), ...russh().security(), ...webauthnRs().security(), ...x25519Dalek().security(), ...x509Parser().security()];
          const versions = cryptoInventory().crateVersions(file.path, (path) => { try { return files.exists(path) ? files.read(path) : null; } catch { return null; } });
          return (await cryptoInventory().scanRust(parse(file).root(), crates, reexports, versions)) ?? undefined;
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
