/**
 * openssl and ssh-keygen command lines in shell scripts, Dockerfile RUN instructions, Makefile
 * recipes and CI YAML `run:` steps. Also `cosign sign` / `sign-blob` / `attest` in those same
 * lines, and signing `uses:` steps (`actions/attest`, `actions/attest-sbom`,
 * `actions/attest-build-provenance`, `sigstore/gh-action-sigstore-python`,
 * `slsa-framework/slsa-github-generator`), plus conditional Docker GitHub Builder signing.
 * A text match: these files are not in the semantic index.
 * Unknown subcommands are still findings (`family: "unknown"`) and the command is kept on the
 * record. `version`, `rand` and the other non-public-key subcommands are not. `evidence_level` is `"command"` for the report; the Factory schema only allows
 * live/code/stated, so `crypto-inventory-1`'s command record stays `code`.
 *
 * Keyless `cosign sign`, `sign-blob` and `attest` (no `--key`, no `--sk`) generate an ephemeral
 * ECDSA P-256 key: `signerFromNewKey("")` calls `ParseSignatureAlgorithmFlag`, which fills an
 * empty algorithm with `PKIX_ECDSA_P256_SHA_256` (sigstore/cosign `signcommon/common.go`).
 * `sign-blob --signing-algorithm` is that flag's documented names (`ecdsa-sha2-256-nistp256`
 * and the other rows in sigstore `pkg/signature/algorithm_registry.go`). A `--key` or `--sk`
 * decides the algorithm, and it stays unknown. A signing action's algorithm is not fixed here.
 */
import { CURVES } from "../../crypto-inventory/1/src/vocab.ts";

/** One command line that generates, signs or otherwise uses a public key. */
export interface CommandUse {
  file: string;
  line: number;
  tool: string;
  /** The command, collapsed, so the finding title shows what was run. */
  api: string;
  operation: string;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  function: string;
  proposed: "confirmable" | "needs_validation";
  blockers: string[];
  /** Report layer. Factory records keep `code` (their schema has no `command`). */
  evidence_level: "command";
}

/** Tools this pass replaces, so the generic command-line scan does not report them twice. */
export const REPLACED_TOOLS = new Set(["openssl", "ssh-keygen"]);

/** cosign subcommands and signing actions this pass classifies, so the generic scan does not report them twice. */
function replacedSigning(command: { tool: string; api?: string }): boolean {
  if (!command.api) return false;
  if (command.tool === "cosign" && /^cosign (sign-blob|sign|attest)$/.test(command.api)) return true;
  return command.tool === "github-action" && /^uses: (actions\/attest(?:-build-provenance|-sbom)?|sigstore\/gh-action-sigstore-python|slsa-framework\/slsa-github-generator)/.test(command.api);
}

const SHELL = /\.(sh|bash)$/i;
const DOCKER = /(^|\/)Dockerfile(\.[^/]*)?$|\.dockerfile$/i;
const MAKE = /(^|\/)(GNU)?[Mm]akefile$|\.mk$/i;
const YAML = /\.ya?ml$/i;

/** A shell script, Dockerfile, Makefile or YAML file this pass reads. */
export function isCommandFile(file: string): boolean {
  const base = file.split("/").pop() ?? file;
  return SHELL.test(base) || DOCKER.test(file) || MAKE.test(base) || MAKE.test(file) || YAML.test(base);
}

/**
 * Drop openssl and ssh-keygen hits from the generic command scan on files this pass reads, so they
 * are not reported twice. Other files (a justfile, a `.zsh` script) keep the generic hits.
 */
export function withoutReplacedCommands<T extends { file: string; commands: readonly { tool: string; api?: string }[] }>(outputs: readonly T[]): T[] {
  return outputs.map((item) => (isCommandFile(item.file) ? { ...item, commands: item.commands.filter((command) => !REPLACED_TOOLS.has(command.tool) && !replacedSigning(command)) } : item)) as T[];
}

const WRAPPERS = new Set(["sudo", "command", "exec", "time", "nice", "nohup", "env"]);

interface Hit {
  tool: "openssl" | "ssh-keygen" | "cosign";
  args: string[];
  command: string;
}

function stripQuotes(token: string): string {
  if (token.length >= 2 && ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'")))) return token.slice(1, -1);
  return token;
}

function varName(token: string): string | null {
  const bare = stripQuotes(token);
  return /^\$\{([A-Za-z_][\w]*)\}$/.exec(bare)?.[1] ?? /^\$([A-Za-z_][\w]*)$/.exec(bare)?.[1] ?? null;
}

function isOpenssl(token: string): boolean {
  const bare = stripQuotes(token);
  if (/(^|\/)openssl$/i.test(bare)) return true;
  const name = varName(token);
  return name !== null && /openssl/i.test(name);
}

function isSshKeygen(token: string): boolean {
  const bare = stripQuotes(token);
  if (/(^|\/)ssh-keygen$/i.test(bare)) return true;
  const name = varName(token);
  return name !== null && /ssh-?keygen/i.test(name);
}

function isCosign(token: string): boolean {
  return /(^|\/)cosign$/i.test(stripQuotes(token));
}

/** Words of one shell segment, quotes kept on the token. */
function tokenize(segment: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < segment.length) {
    if (/\s/.test(segment[i]!)) {
      i += 1;
      continue;
    }
    const quote = segment[i] === '"' || segment[i] === "'" ? segment[i] : null;
    if (quote) {
      let j = i + 1;
      while (j < segment.length && segment[j] !== quote) {
        if (segment[j] === "\\" && quote === '"') j += 1;
        j += 1;
      }
      out.push(segment.slice(i, Math.min(j + 1, segment.length)));
      i = j + 1;
      continue;
    }
    let j = i;
    while (j < segment.length && !/\s/.test(segment[j]!)) j += 1;
    out.push(segment.slice(i, j));
    i = j;
  }
  return out;
}

/** `&&`, `||`, `;` and `|` outside quotes. A `#` outside quotes ends the segment. */
function splitSegments(line: string): string[] {
  const parts: string[] = [];
  let cur = "";
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quote) {
      cur += c;
      if (c === "\\" && quote === '"' && i + 1 < line.length) {
        cur += line[++i];
        continue;
      }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      cur += c;
      continue;
    }
    if (c === "#") break;
    const two = c + (line[i + 1] ?? "");
    if (two === "&&" || two === "||") {
      parts.push(cur);
      cur = "";
      i += 1;
      continue;
    }
    if (c === ";" || c === "|") {
      parts.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** The openssl or ssh-keygen invocation in command position, if this segment is one. */
function invocation(segment: string): Hit | null {
  const tokens = tokenize(segment);
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i]!;
    if (/^[A-Za-z_][\w]*=/.test(stripQuotes(token))) {
      i += 1;
      continue;
    }
    if (WRAPPERS.has(stripQuotes(token))) {
      i += 1;
      continue;
    }
    break;
  }
  const head = tokens[i];
  if (!head) return null;
  const tool = isSshKeygen(head) ? "ssh-keygen" : isOpenssl(head) ? "openssl" : isCosign(head) ? "cosign" : null;
  if (!tool) return null;
  const args = tokens.slice(i + 1).map(stripQuotes);
  if (tool === "cosign") {
    const sub = args.find((arg) => !arg.startsWith("-"));
    if (sub !== "sign" && sub !== "sign-blob" && sub !== "attest") return null;
  }
  const command = [stripQuotes(head), ...args].join(" ").replace(/\s+/g, " ").slice(0, 180);
  return { tool, args, command };
}

/** Also look inside `$(...)` and backticks, so a substitution that runs the tool is not dropped. */
function hitsIn(line: string): Hit[] {
  const out: Hit[] = [];
  const seen = new Set<string>();
  const add = (segment: string) => {
    const hit = invocation(segment);
    if (!hit || seen.has(hit.command)) return;
    seen.add(hit.command);
    out.push(hit);
  };
  for (const segment of splitSegments(line)) add(segment);
  const nested = /\$\(([^)]*)\)|`([^`]*)`/g;
  let match: RegExpExecArray | null;
  while ((match = nested.exec(line))) for (const segment of splitSegments(match[1] ?? match[2] ?? "")) add(segment);
  return out;
}

function joinContinuations(text: string): { line: number; text: string }[] {
  const raw = text.split(/\r?\n/);
  const out: { line: number; text: string }[] = [];
  for (let i = 0; i < raw.length; i++) {
    const start = i;
    let line = raw[i] ?? "";
    while (/\\\s*$/.test(line) && i + 1 < raw.length && i - start < 30) line = line.replace(/\\\s*$/, " ") + (raw[++i] ?? "").trim();
    out.push({ line: start + 1, text: line });
  }
  return out;
}

function dockerRuns(text: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  for (const row of joinContinuations(text)) {
    const match = /^\s*RUN\s+([\s\S]*)$/i.exec(row.text);
    if (!match) continue;
    let body = match[1]!.trim();
    if (body.startsWith("[")) {
      try {
        const parsed = JSON.parse(body) as unknown;
        if (Array.isArray(parsed)) body = parsed.map((part) => String(part)).join(" ");
      } catch {
        /* a shell form that happens to start with `[` */
      }
    }
    out.push({ line: row.line, text: body });
  }
  return out;
}

function makeLines(text: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  for (const row of joinContinuations(text)) {
    const trimmed = row.text.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const recipe = /^\t/.test(row.text);
    const assignment = /^[A-Za-z_][\w]*\s*[:?+]?=/.test(trimmed);
    if (recipe || !assignment || /\$\(shell\s/.test(row.text)) out.push(row);
  }
  return out;
}

function yamlRuns(text: string): { line: number; text: string }[] {
  const lines = text.split(/\r?\n/);
  const out: { line: number; text: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const match = /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(lines[i] ?? "");
    if (!match) continue;
    let rest = match[2]!.trim();
    if ((rest.startsWith('"') && rest.endsWith('"') && rest.length >= 2) || (rest.startsWith("'") && rest.endsWith("'") && rest.length >= 2)) rest = rest.slice(1, -1);
    if (/^[|>][+-]?$/.test(rest)) {
      let bodyIndent = -1;
      for (let j = i + 1; j < lines.length; j++) {
        const row = lines[j] ?? "";
        if (!row.trim()) continue;
        const indent = /^\s*/.exec(row)?.[0].length ?? 0;
        if (bodyIndent < 0) bodyIndent = indent;
        if (indent < bodyIndent) break;
        const body = row.slice(bodyIndent);
        if (body.trim() && !body.trim().startsWith("#")) out.push({ line: j + 1, text: body });
      }
      continue;
    }
    if (rest && !rest.startsWith("#")) out.push({ line: i + 1, text: rest });
  }
  return out;
}

function shellLines(text: string): { line: number; text: string }[] {
  return joinContinuations(text).filter((row) => {
    const trimmed = row.text.trim();
    return trimmed.length > 0 && !trimmed.startsWith("#");
  });
}

function linesOf(file: string, text: string): { line: number; text: string }[] {
  const base = file.split("/").pop() ?? file;
  if (DOCKER.test(file)) return dockerRuns(text);
  if (MAKE.test(base) || MAKE.test(file)) return makeLines(text);
  if (YAML.test(base)) return yamlRuns(text);
  return shellLines(text);
}

function flag(args: readonly string[], name: string): string | null {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === name) return args[i + 1] ?? null;
    if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
  }
  return null;
}

function hasFlag(args: readonly string[], name: string): boolean {
  return args.some((arg) => arg === name || arg.startsWith(`${name}=`));
}

function curveOf(name: string | null | undefined): { parameters: string; key_bits: number } | null {
  if (!name) return null;
  if (CURVES[name]) return CURVES[name]!;
  const lower = name.toLowerCase();
  const found = Object.entries(CURVES).find(([key]) => key.toLowerCase() === lower);
  return found ? found[1]! : null;
}

function pkeyopt(args: readonly string[], key: string): string | null {
  for (const arg of args) {
    const match = new RegExp(`(?:^|:)${key}:(\\S+)`).exec(arg);
    if (match) return match[1]!;
  }
  const opt = flag(args, "-pkeyopt");
  if (!opt) return null;
  return new RegExp(`^${key}:(.+)$`).exec(opt)?.[1] ?? null;
}

interface Classified {
  operation: string;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  function: string;
  blockers: string[];
}

/**
 * openssl subcommands that are not a public-key operation. `version` prints a build string.
 * `rand` and `enc` are symmetric. A name not in this set is still a finding.
 */
const OPENSSL_NOT_PUBLIC_KEY = new Set([
  "version", "help", "list", "errstr", "speed", "ciphers",
  "rand", "enc", "passwd", "kdf",
  "s_client", "s_server", "s_time",
  "asn1parse", "base64", "prime",
]);

function opensslSubcommand(args: readonly string[]): string | null {
  return args.find((arg) => !arg.startsWith("-")) ?? null;
}

/** Value-bearing x509 options: a filename or another operand can look like a flag. */
const X509_VALUE_OPTIONS = new Set([
  "-in", "-passin", "-copy_extensions", "-inform", "-vfyopt", "-key", "-keyform", "-signkey",
  "-out", "-outform", "-dateopt", "-certopt", "-nameopt", "-ext", "-checkend", "-checkhost",
  "-checkemail", "-checkip", "-set_serial", "-not_before", "-not_after", "-days", "-set_issuer",
  "-set_subject", "-subj", "-force_pubkey", "-extfile", "-extensions", "-sigopt", "-CA", "-CAform",
  "-CAkey", "-CAkeyform", "-CAserial", "-setalias", "-addtrust", "-addreject", "-rand", "-writerand",
  "-engine", "-provider", "-provider-path", "-provparam", "-propquery",
]);

const REQ_VALUE_OPTIONS = new Set([
  ...X509_VALUE_OPTIONS, "-newkey", "-keyout", "-passout", "-pkeyopt", "-config", "-section",
  "-reqexts", "-addext",
]);

function opensslOptions(args: readonly string[], valueOptions: ReadonlySet<string>): Set<string> {
  const options = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--") break;
    const option = arg.split("=", 1)[0]!;
    options.add(option);
    if (option === arg && valueOptions.has(option)) i++;
  }
  return options;
}

function classifyOpenssl(args: readonly string[]): Classified | null {
  const sub = opensslSubcommand(args);
  if (sub && OPENSSL_NOT_PUBLIC_KEY.has(sub)) return null;
  const rest = sub ? args.slice(args.indexOf(sub) + 1) : args;
  const unknown = (operation = "other"): Classified => ({ operation, family: "unknown", algorithm: null, parameters: null, key_bits: null, function: "other", blockers: [] });
  if (sub === "genrsa") {
    const bits = [...rest].reverse().find((arg) => /^\d{3,5}$/.test(arg));
    return { operation: "keygen", family: "RSA", algorithm: "RSA", parameters: null, key_bits: bits ? Number(bits) : null, function: "other", blockers: [] };
  }
  if (sub === "genpkey") {
    const alg = flag(rest, "-algorithm")?.toLowerCase() ?? null;
    const bits = pkeyopt(rest, "rsa_keygen_bits");
    const curve = curveOf(pkeyopt(rest, "ec_paramgen_curve"));
    if (alg === "rsa" || alg === "rsa-pss") return { operation: "keygen", family: "RSA", algorithm: "RSA", parameters: null, key_bits: bits ? Number(bits) : null, function: "other", blockers: [] };
    if (alg === "ec") return { operation: "keygen", family: "ECDSA", algorithm: curve ? `ECDSA ${curve.parameters}` : "ECDSA", parameters: curve?.parameters ?? null, key_bits: curve?.key_bits ?? null, function: "other", blockers: curve ? [] : ["curve is not a known name on the command line"] };
    if (alg === "ed25519" || alg === "ed448") {
      const bits = alg === "ed25519" ? 256 : 448;
      return { operation: "keygen", family: "EdDSA", algorithm: alg === "ed25519" ? "Ed25519" : "Ed448", parameters: alg === "ed25519" ? "Ed25519" : "Ed448", key_bits: bits, function: "signature", blockers: [] };
    }
    if (alg === "x25519" || alg === "x448") {
      const bits = alg === "x25519" ? 256 : 448;
      return { operation: "keygen", family: alg === "x25519" ? "X25519" : "X448", algorithm: alg === "x25519" ? "X25519" : "X448", parameters: alg.toUpperCase(), key_bits: bits, function: "key_exchange", blockers: [] };
    }
    return { ...unknown("keygen"), blockers: ["the -algorithm value is not a public-key algorithm this pass knows"] };
  }
  if (sub === "ecparam") {
    const curve = curveOf(flag(rest, "-name"));
    if (!curve && !hasFlag(rest, "-name") && !hasFlag(rest, "-genkey")) return unknown("keygen");
    return { operation: "keygen", family: "ECDSA", algorithm: curve ? `ECDSA ${curve.parameters}` : "ECDSA", parameters: curve?.parameters ?? null, key_bits: curve?.key_bits ?? null, function: "other", blockers: curve ? [] : ["curve is not a known name on the command line"] };
  }
  if (sub === "req") {
    if (opensslOptions(rest, REQ_VALUE_OPTIONS).has("-help")) return null;
    const nk = /-newkey(?:=|\s+)(rsa|ec)(?::(\S+))?/i.exec(rest.join(" ")) ?? null;
    const kind = flag(rest, "-newkey") ?? nk?.[1] ?? null;
    const extra = kind?.includes(":") ? kind.split(":")[1]! : nk?.[2] ?? null;
    const type = kind?.split(":")[0]?.toLowerCase() ?? null;
    if (type === "rsa") {
      const bits = extra && /^\d+$/.test(extra) ? Number(extra) : null;
      return { operation: hasFlag(rest, "-x509") ? "sign" : "keygen", family: "RSA", algorithm: "RSA", parameters: null, key_bits: bits, function: "signature", blockers: [] };
    }
    if (type === "ec") {
      const curve = curveOf(extra) ?? curveOf(pkeyopt(rest, "ec_paramgen_curve"));
      return { operation: hasFlag(rest, "-x509") ? "sign" : "keygen", family: "ECDSA", algorithm: curve ? `ECDSA ${curve.parameters}` : "ECDSA", parameters: curve?.parameters ?? null, key_bits: curve?.key_bits ?? null, function: "signature", blockers: curve ? [] : ["curve is not a known name on the command line"] };
    }
    return { operation: "sign", family: "unknown", algorithm: null, parameters: null, key_bits: null, function: "signature", blockers: ["certificate request: the key passed with -key or -newkey decides the algorithm"] };
  }
  if (sub === "x509") {
    const options = opensslOptions(rest, X509_VALUE_OPTIONS);
    if (options.has("-help")) return null;
    // x509 also reads, inspects and converts existing certificates. Only a signing
    // input requests issuance; printing flags can be combined with signing.
    if (!["-key", "-signkey", "-CA"].some((option) => options.has(option))) {
      return unknown(options.has("-pubkey") ? "key-export" : "cert-parse");
    }
    return { ...unknown("sign"), function: "signature", blockers: ["certificate issuance: the signing key decides the algorithm"] };
  }
  if (sub === "ca") {
    return { operation: "sign", family: "unknown", algorithm: null, parameters: null, key_bits: null, function: "signature", blockers: ["certificate issuance: the CA key decides the algorithm"] };
  }
  if (sub === "dgst") {
    const digest = rest.find((arg) => /^-sha\d+$/i.test(arg) || arg.toLowerCase() === "-sha1" || arg.toLowerCase() === "-md5");
    const op = hasFlag(rest, "-sign") ? "sign" : hasFlag(rest, "-verify") || hasFlag(rest, "-prverify") ? "verify" : "other";
    const body = digest?.replace(/^-/, "") ?? "";
    const sha = /^sha(\d+)$/i.exec(body);
    const name = digest ? (sha ? `SHA-${sha[1]}` : body.toUpperCase()) : null;
    return { operation: op, family: "unknown", algorithm: null, parameters: name, key_bits: null, function: op === "other" ? "other" : "signature", blockers: [op === "other" ? "digest command: the hash is named, the key algorithm is not" : "the key passed with -sign or -verify decides the algorithm"] };
  }
  if (sub === "dhparam") {
    const bits = [...rest].reverse().find((arg) => /^\d{3,5}$/.test(arg));
    return { operation: "keygen", family: "DH", algorithm: "Diffie-Hellman", parameters: null, key_bits: bits ? Number(bits) : null, function: "key_exchange", blockers: [] };
  }
  if (sub === "gendsa") return { operation: "keygen", family: "DSA", algorithm: "DSA", parameters: null, key_bits: null, function: "signature", blockers: ["key size is not on the command line"] };
  return unknown();
}

/** sigstore flag name → curve or RSA size. From `algorithm_registry.go`. */
const COSIGN_ALGORITHMS: Record<string, { family: string; algorithm: string; parameters: string | null; key_bits: number }> = {
  "ecdsa-sha2-256-nistp256": { family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256 },
  "ecdsa-sha2-384-nistp384": { family: "ECDSA", algorithm: "ECDSA P-384", parameters: "P-384", key_bits: 384 },
  "ecdsa-sha2-256-nistp384": { family: "ECDSA", algorithm: "ECDSA P-384", parameters: "P-384", key_bits: 384 },
  "ecdsa-sha2-512-nistp521": { family: "ECDSA", algorithm: "ECDSA P-521", parameters: "P-521", key_bits: 521 },
  "ecdsa-sha2-256-nistp521": { family: "ECDSA", algorithm: "ECDSA P-521", parameters: "P-521", key_bits: 521 },
  "rsa-sign-pkcs1-2048-sha256": { family: "RSA", algorithm: "RSA", parameters: null, key_bits: 2048 },
  "rsa-sign-pkcs1-3072-sha256": { family: "RSA", algorithm: "RSA", parameters: null, key_bits: 3072 },
  "rsa-sign-pkcs1-4096-sha256": { family: "RSA", algorithm: "RSA", parameters: null, key_bits: 4096 },
  "rsa-sign-pss-2048-sha256": { family: "RSA", algorithm: "RSA", parameters: null, key_bits: 2048 },
  "rsa-sign-pss-3072-sha256": { family: "RSA", algorithm: "RSA", parameters: null, key_bits: 3072 },
  "rsa-sign-pss-4096-sha256": { family: "RSA", algorithm: "RSA", parameters: null, key_bits: 4096 },
};

const P256: Classified = { operation: "sign", family: "ECDSA", algorithm: "ECDSA P-256", parameters: "P-256", key_bits: 256, function: "signature", blockers: [] };

/**
 * Keyless cosign (no `--key`, no `--sk`) is ECDSA P-256. `--signing-algorithm` is read only
 * then: with a key, the key wins and the algorithm stays unknown.
 */
function classifyCosign(args: readonly string[]): Classified {
  if (hasFlag(args, "--key") || hasFlag(args, "--sk")) {
    return { operation: "sign", family: "unknown", algorithm: null, parameters: null, key_bits: null, function: "signature", blockers: [hasFlag(args, "--sk") ? "a hardware security key decides the algorithm" : "the key named with --key decides the algorithm"] };
  }
  const named = flag(args, "--signing-algorithm");
  if (named) {
    const known = COSIGN_ALGORITHMS[named.toLowerCase()];
    if (!known) return { operation: "sign", family: "unknown", algorithm: null, parameters: null, key_bits: null, function: "signature", blockers: ["--signing-algorithm is not a name this pass knows"] };
    return { operation: "sign", family: known.family, algorithm: known.algorithm, parameters: known.parameters, key_bits: known.key_bits, function: "signature", blockers: [] };
  }
  return P256;
}

const SIGNING_USES: { test: (action: string) => boolean; api: string }[] = [
  { test: (action) => action.startsWith("actions/attest-build-provenance@"), api: "uses: actions/attest-build-provenance" },
  { test: (action) => action.startsWith("actions/attest-sbom@"), api: "uses: actions/attest-sbom" },
  { test: (action) => action.startsWith("actions/attest@"), api: "uses: actions/attest" },
  { test: (action) => action.startsWith("sigstore/gh-action-sigstore-python@"), api: "uses: sigstore/gh-action-sigstore-python" },
  { test: (action) => /^slsa-framework\/slsa-github-generator(?:\/|@)/.test(action), api: "uses: slsa-framework/slsa-github-generator" },
];

/** Signing `uses:` steps. Installers (`sigstore/cosign-installer`) are not signing. Algorithm stays unknown. */
function usesSigning(file: string, text: string): CommandUse[] {
  const out: CommandUse[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const match = /^\s*(?:-\s+)?uses:\s*(.*)$/.exec(lines[i] ?? "");
    if (!match) continue;
    let action = match[1]!.trim();
    if ((action.startsWith('"') && action.endsWith('"')) || (action.startsWith("'") && action.endsWith("'"))) action = action.slice(1, -1);
    action = action.replace(/\s+#.*$/, "").trim();
    const known = SIGNING_USES.find((item) => item.test(action));
    if (!known) continue;
    out.push({
      file,
      line: i + 1,
      tool: "github-action",
      api: known.api,
      operation: "sign",
      family: "unknown",
      algorithm: null,
      parameters: null,
      key_bits: null,
      function: "signature",
      proposed: "needs_validation",
      blockers: ["the action signs; its algorithm is not fixed in this repository"],
      evidence_level: "command",
    });
  }
  return out;
}

const DOCKER_BUILDER = /^(docker\/github-builder\/\.github\/workflows\/(?:build|bake)\.yml)@v1(?:\.\d+\.\d+)?$/;

/** Direct properties in a block YAML mapping; do not read nested steps or block scalars as inputs. */
function yamlProperties(lines: readonly string[], start: number, end: number, parentIndent: number) {
  const entries: { key: string; value: string; index: number; end: number; indent: number }[] = [];
  let indent: number | undefined;
  for (let i = start; i < end; i++) {
    const line = lines[i]!;
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const depth = /^ */.exec(line)![0].length;
    if (depth <= parentIndent) {
      if (entries.length) entries.at(-1)!.end = i;
      break;
    }
    indent ??= depth;
    if (depth !== indent) continue;
    if (entries.length) entries.at(-1)!.end = i;
    const match = /^([\w-]+):(?:\s+(.*)|$)/.exec(line.slice(indent));
    if (match) entries.push({ key: match[1]!, value: stripQuotes((match[2] ?? "").replace(/\s+#.*$/, "").trim()), index: i, end, indent });
  }
  return entries;
}

/** Known sign modes, including the common Actions conditional with two literal string branches. */
function signModes(value: string): string[] {
  if (/^(true|false|auto)$/.test(value)) return [value];
  const branch = /^\$\{\{\s*[\w.]+(?:\s*(?:==|!=)\s*'[^']*')?\s*&&\s*'(true|false|auto)'\s*\|\|\s*'(true|false|auto)'\s*\}\}$/.exec(value);
  return branch ? [branch[1]!, branch[2]!] : [];
}

function possiblyPublishes(value: string | undefined): boolean {
  // Static true, or a runtime reference/test (not a constant-false expression).
  return value === "true" || /^\$\{\{\s*(?:true|[\w-]+(?:\.[\w-]+)+(?:\s*(?:==|!=)\s*'[^']*')?)\s*\}\}$/.test(value ?? "");
}

/** https://github.com/docker/github-builder/tree/v1 — build/bake sign true, or auto on publish. */
function builderSigning(file: string, text: string): CommandUse[] {
  if (!/(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/i.test(file) || !text.includes("docker/github-builder/")) return [];
  const lines = text.split(/\r?\n/);
  const jobs = yamlProperties(lines, 0, lines.length, -1).find(({ key, value }) => key === "jobs" && !value);
  if (!jobs) return [];
  return yamlProperties(lines, jobs.index + 1, jobs.end, jobs.indent).flatMap((job): CommandUse[] => {
    const props = yamlProperties(lines, job.index + 1, job.end, job.indent);
    const uses = props.find(({ key }) => key === "uses");
    const workflow = DOCKER_BUILDER.exec(uses?.value ?? "")?.[1];
    if (!workflow || !uses) return [];
    const withProp = props.find(({ key, value }) => key === "with" && !value);
    if (!withProp) return [];
    const inputs = yamlProperties(lines, withProp.index + 1, withProp.end, withProp.indent);
    const input = (name: string) => inputs.find(({ key }) => key === name);
    const sign = input("sign");
    const modes = signModes(sign?.value ?? "auto");
    const output = input("output")?.value;
    const publish = input(output === "image" ? "push" : "artifact-upload")?.value;
    const auto = (output === "image" || output === "local") && possiblyPublishes(publish);
    if (!modes.includes("true") && !(modes.includes("auto") && auto)) return [];
    return [{
      file, line: (sign ?? uses).index + 1, tool: "github-action", api: `uses: ${workflow}`,
      operation: "sign", function: "signature", family: "unknown", algorithm: null,
      parameters: null, key_bits: null, proposed: "needs_validation", evidence_level: "command",
      blockers: ["reusable workflow signing may depend on runtime inputs; its algorithm is not fixed here"],
    }];
  });
}

/** The argument-taking short options from OpenSSH's ssh-keygen getopt string. */
const SSH_KEYGEN_VALUE_OPTIONS = "CDEFIMNOPRVYZabfgmnrstwz";

function classifySsh(args: readonly string[]): Classified {
  // OpenSSH accepts bundled short options (e.g. -lf). A value-bearing option
  // consumes the rest of its bundle or the next argument, even if it looks like a flag.
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (!/^-[A-Za-z]/.test(arg)) break;
    for (let j = 1; j < arg.length; j++) {
      const opt = arg[j]!;
      if (opt === "l" || opt === "B") {
        return { operation: "other", family: "unknown", algorithm: null, parameters: null, key_bits: null, function: "other", blockers: ["fingerprints an existing key; does not generate one"] };
      }
      if (SSH_KEYGEN_VALUE_OPTIONS.includes(opt)) {
        if (j === arg.length - 1) i++;
        break;
      }
    }
  }
  const type = flag(args, "-t")?.toLowerCase() ?? null;
  const bits = flag(args, "-b");
  const n = bits && /^\d+$/.test(bits) ? Number(bits) : null;
  if (type === "rsa") return { operation: "keygen", family: "RSA", algorithm: "RSA", parameters: null, key_bits: n, function: "signature", blockers: [] };
  if (type === "ecdsa") {
    const known = n === 384 ? { parameters: "P-384", key_bits: 384 } : n === 521 ? { parameters: "P-521", key_bits: 521 } : n === 256 ? { parameters: "P-256", key_bits: 256 } : null;
    return { operation: "keygen", family: "ECDSA", algorithm: known ? `ECDSA ${known.parameters}` : "ECDSA", parameters: known?.parameters ?? null, key_bits: known?.key_bits ?? null, function: "signature", blockers: n !== null && !known ? ["curve size is not a known -b value"] : [] };
  }
  if (type === "ed25519") return { operation: "keygen", family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature", blockers: [] };
  if (type === "dsa") return { operation: "keygen", family: "DSA", algorithm: "DSA", parameters: null, key_bits: n, function: "signature", blockers: [] };
  return { operation: "keygen", family: "unknown", algorithm: null, parameters: null, key_bits: null, function: "other", blockers: ["ssh-keygen does not name a known -t type"] };
}

function finish(file: string, line: number, hit: Hit, classified: Classified): CommandUse {
  const blockers = [...classified.blockers];
  const known = classified.family !== "unknown" && classified.algorithm !== null && typeof classified.key_bits === "number";
  if (!known && !blockers.length) blockers.push(classified.family === "unknown" ? "the command does not name the algorithm" : "key size is not on the command line");
  return {
    file,
    line,
    tool: hit.tool,
    api: hit.command,
    operation: classified.operation,
    family: classified.family,
    algorithm: classified.algorithm,
    parameters: classified.parameters,
    key_bits: classified.key_bits,
    function: classified.function,
    proposed: known ? "confirmable" : "needs_validation",
    blockers,
    evidence_level: "command",
  };
}

/**
 * openssl, ssh-keygen and cosign invocations in one file, plus signing `uses:` steps in YAML.
 * Empty when the path is not a shell script, Dockerfile, Makefile or YAML file. YAML command
 * lines are `run:` steps; reusable workflow signing also reads the job inputs. `cosign verify` is not a finding here.
 */
export function commandUses(file: string, text: string): CommandUse[] {
  if (!isCommandFile(file) || text.length > 1_000_000) return [];
  const out: CommandUse[] = [];
  const seen = new Set<string>();
  for (const row of linesOf(file, text)) {
    if (row.text.length > 4000) continue;
    for (const hit of hitsIn(row.text)) {
      const key = `${row.line}:${hit.command}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const classified = hit.tool === "ssh-keygen" ? classifySsh(hit.args) : hit.tool === "cosign" ? classifyCosign(hit.args) : classifyOpenssl(hit.args);
      if (!classified) continue;
      out.push(finish(file, row.line, hit, classified));
      // `req -newkey … -x509` can both create a key and self-sign a certificate.
      // Keep the two effects distinct, but don't infer keygen from certificate
      // signing with an existing key or input request.
      if (hit.tool === "openssl" && opensslSubcommand(hit.args) === "req" && classified.operation === "sign"
          && (classified.family === "RSA" || classified.family === "ECDSA")) {
        const options = opensslOptions(hit.args.slice(hit.args.indexOf("req") + 1), REQ_VALUE_OPTIONS);
        if (options.has("-newkey") && options.has("-x509") && !options.has("-key") && !options.has("-in")) {
          out.push(finish(file, row.line, hit, { ...classified, operation: "keygen" }));
        }
      }
    }
  }
  if (YAML.test(file.split("/").pop() ?? file)) out.push(...usesSigning(file, text), ...builderSigning(file, text));
  return out.sort((a, b) => a.line - b.line || (a.api === b.api ? 0 : a.api < b.api ? -1 : 1));
}
