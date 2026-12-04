import config from "./patterns.ts";

/** The scanner and its pinned upstream revision, as recorded in an inventory. */
export const SCANNER = "migrate-post-quantum/scan-crypto@6f636d23 (ported, no excerpts)";

/**
 * File names that usually hold secrets or keys. Never opened; listed by name only. Same intent as
 * upstream `SECRET_FILE` / `UNOPENED_KEY_FILE` / `KEY_FILE`.
 */
export const SECRET_FILE =
  /(^|\/)(\.env(\.[^/]*)?|\.npmrc|\.netrc|\.pypirc|\.htpasswd|[^/]*\.tfvars(\.json)?|[^/]*\.tfstate(\.backup)?|credentials(\.json)?|secrets?\.(ya?ml|json|env|toml))$/;
/** Key and certificate file names. Never opened; listed by name only. */
export const KEY_FILE = /(\.(pem|key|crt|cer|der|p12|pfx|jks|keystore|pub)|(^|\/)id_(rsa|dsa|ecdsa|ed25519))$/;
/** The same files as globs, so a file walk can exclude them and the engine never opens them. */
export const SECRET_GLOBS: readonly string[] = [
  "**/.env",
  "**/.env.*",
  "**/.npmrc",
  "**/.netrc",
  "**/.pypirc",
  "**/.htpasswd",
  "**/*.tfvars",
  "**/*.tfvars.json",
  "**/*.tfstate",
  "**/*.tfstate.backup",
  "**/credentials",
  "**/credentials.json",
  "**/secret.*",
  "**/secrets.*",
  "**/*.pem",
  "**/*.key",
  "**/*.crt",
  "**/*.cer",
  "**/*.der",
  "**/*.p12",
  "**/*.pfx",
  "**/*.jks",
  "**/*.keystore",
  "**/*.pub",
  "**/id_rsa",
  "**/id_dsa",
  "**/id_ecdsa",
  "**/id_ed25519",
];
/** The upstream scanner's ignored directories, as globs. */
export const IGNORED_DIR_GLOBS: readonly string[] = (config.ignore_directories as string[]).map((dir) => `**/${dir}/**`);

const PRIVATE_KEY_BEGIN = /-----BEGIN ([A-Z0-9 ]+ )?PRIVATE KEY-----/;
const PRIVATE_KEY_END = /-----END ([A-Z0-9 ]+ )?PRIVATE KEY-----/;

const compiled = (config.patterns as { id: string; family: string; regex: string }[]).map((pattern) => ({ id: pattern.id, family: pattern.family, re: new RegExp(pattern.regex) }));
const globToRegExp = (glob: string) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
const manifestMatchers = Object.entries(config.manifests as Record<string, string[]>).flatMap(([ecosystem, names]) => names.map((name) => ({ ecosystem, re: globToRegExp(name) })));
const libraryMatchers: Record<string, { name: string; re: RegExp }[]> = Object.fromEntries(
  Object.entries(config.libraries as Record<string, string[]>).map(([ecosystem, names]) => [
    ecosystem,
    names.map((name) => ({ name, re: new RegExp(`(^|[^A-Za-z0-9_.@-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Za-z0-9_.-])`, ecosystem === "pypi" ? "i" : "") })),
  ]),
);

/** A candidate location: a place to read, never a finding, and never any text from the file. */
export interface Candidate {
  pattern: string;
  family: string;
  file: string;
  line: number;
  library?: string;
  ecosystem?: string;
}

/**
 * Candidate locations in one file, by the upstream line patterns. Per pattern at most
 * `maxPerFile` are kept; the rest are counted in `suppressed`. A private key block is one
 * candidate and its body is skipped. Manifests are matched against the upstream library list
 * once per library; lock files get only that.
 */
function candidates(file: string, text: string, maxPerFile = 8): { candidates: Candidate[]; suppressed: number } {
  const base = file.split("/").pop()!;
  const ecosystem = manifestMatchers.find((matcher) => matcher.re.test(base))?.ecosystem ?? null;
  const lockFile = ecosystem !== null && /lock|\.sum$|shrinkwrap/.test(base);
  const out: Candidate[] = [];
  const perPattern = new Map<string, number>();
  const seenLibraries = new Set<string>();
  let suppressed = 0;
  let inKey = false;
  const push = (candidate: Candidate) => {
    const n = (perPattern.get(candidate.pattern) ?? 0) + 1;
    perPattern.set(candidate.pattern, n);
    if (n <= maxPerFile) out.push(candidate);
    else suppressed += 1;
  };
  text.split(/\r?\n/).forEach((line, index) => {
    const lineNo = index + 1;
    if (inKey) {
      if (PRIVATE_KEY_END.test(line)) inKey = false;
      return;
    }
    if (PRIVATE_KEY_BEGIN.test(line)) {
      inKey = !PRIVATE_KEY_END.test(line);
      push({ pattern: "private-key-material", family: "unknown", file, line: lineNo });
      return;
    }
    if (ecosystem) {
      for (const library of libraryMatchers[ecosystem] ?? []) {
        if (seenLibraries.has(library.name) || !library.re.test(line)) continue;
        seenLibraries.add(library.name);
        out.push({ pattern: "crypto-library", family: "unknown", file, line: lineNo, library: library.name, ecosystem });
      }
    }
    if (lockFile || line.length > 4000) return;
    for (const pattern of compiled) if (pattern.re.test(line)) push({ pattern: pattern.id, family: pattern.family, file, line: lineNo });
  });
  return { candidates: out, suppressed };
}

/**
 * The upstream candidate scanner of Factory-AI/migrate-post-quantum @ 6f636d23 (MIT), as a tool
 * model: its line patterns, unchanged, give places to read in any text file. A candidate is
 * never a finding.
 *
 * ```ts
 * const scan = scanCrypto();
 * forEachFile({ include, exclude: [...scan.secretGlobs, ...scan.ignoredDirGlobs] }, (file) => scan.candidates(file.path, file.text));
 * ```
 */
export function scanCrypto() {
  return {
    /** Candidate locations in one file (file and line only). */
    candidates,
    /** Globs of files that usually hold secrets or keys: exclude them so they are never opened. */
    secretGlobs: SECRET_GLOBS,
    /** Globs of the directories the upstream scanner ignores. */
    ignoredDirGlobs: IGNORED_DIR_GLOBS,
    /** Whether a path is named like a secret file. */
    isSecretFile: (path: string): boolean => SECRET_FILE.test(path),
    /** Whether a path is named like a key or certificate file. */
    isKeyFile: (path: string): boolean => KEY_FILE.test(path),
    /** The scanner and its pinned revision. */
    scanner: SCANNER,
  };
}

export default scanCrypto;
