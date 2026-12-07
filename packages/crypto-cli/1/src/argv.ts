import { CMD_CURVE as CURVES } from "./curves.ts";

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

export interface Classified {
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

export type Tool = "openssl" | "ssh-keygen" | "cosign";

/** Classify already tokenized arguments. Shell quoting is the caller's concern. */
export function classifyArgv(tool: Tool, args: readonly string[]): Classified[] {
  const result = tool === "ssh-keygen" ? classifySsh(args) : tool === "cosign" ? classifyCosign(args) : classifyOpenssl(args);
  if (!result) return [];
  // A request can both generate a key and self-sign a certificate.
  if (tool === "openssl" && opensslSubcommand(args) === "req" && result.operation === "sign"
      && (result.family === "RSA" || result.family === "ECDSA")) {
    const options = opensslOptions(args.slice(args.indexOf("req") + 1), REQ_VALUE_OPTIONS);
    if (options.has("-newkey") && options.has("-x509") && !options.has("-key") && !options.has("-in")) {
      return [result, { ...result, operation: "keygen" }];
    }
  }
  return [result];
}

/** CPython subprocess APIs whose first argument/args keyword is the process argv. */
const PYTHON_LAUNCHERS = new Set([
  "subprocess.run", "subprocess.call", "subprocess.check_call", "subprocess.check_output", "subprocess.Popen",
]);
const KEY_SIZE = /^[1-9]\d{0,4}$/;

export function isPythonProcessLauncher(path: string | null): boolean {
  return path !== null && PYTHON_LAUNCHERS.has(path);
}

/**
 * Direct process argv, not shell text. Null denotes an unknown single argument.
 * Accept only command forms with proven selectors and known option arity.
 * File names and passphrases are never included in the returned API label.
 */
export function classifyProcessArgv(argv: readonly (string | null)[]): (Classified & { api: string })[] {
  const [executable, ...args] = argv;
  if (!executable || !/^(?:\/[\w./+-]*\/?)?(?:openssl|ssh-keygen)$/.test(executable)) return [];
  const tool = executable.split("/").at(-1);
  if (tool === "ssh-keygen") {
    const selectors = new Map<string, string>();
    for (let i = 0; i < args.length; i++) {
      const flag = args[i];
      if (flag === "-q") continue;
      if (!flag || !["-a", "-b", "-C", "-f", "-m", "-N", "-t", "-Z"].includes(flag) || i + 1 >= args.length) return [];
      const value = args[++i];
      if (flag !== "-t" && flag !== "-b") continue;
      if (!value || selectors.has(flag) || !(flag === "-t" ? /^[a-z][a-z0-9-]*$/i : KEY_SIZE.test(value))) return [];
      selectors.set(flag, value);
    }
    // Other ssh-keygen modes (sign, verify, import, fingerprint, etc.) are
    // deliberately not treated as generation. Require a literal key type.
    if (!selectors.has("-t")) return [];
    return classifyArgv(tool, [...selectors].flat()).map((result) => ({ ...result, api: tool }));
  }
  if (tool !== "openssl" || args[0] !== "genpkey") return [];
  const selectors: string[] = ["genpkey"];
  const seen = new Set<string>();
  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    if (!flag || !["-algorithm", "-pkeyopt", "-out", "-outform", "-pass"].includes(flag) || i + 1 >= args.length) return [];
    const value = args[++i];
    if (flag !== "-algorithm" && flag !== "-pkeyopt") continue;
    if (!value || !(flag === "-algorithm" ? /^[a-z][a-z0-9-]*$/i : /^[\w-]+:[\w-]+$/.test(value))) return [];
    const key = flag === "-algorithm" ? flag : value.split(":", 1)[0]!;
    if (seen.has(key)) return [];
    if (key === "rsa_keygen_bits" && !KEY_SIZE.test(value.slice(key.length + 1))) return [];
    seen.add(key);
    selectors.push(flag, value);
  }
  if (!seen.has("-algorithm")) return [];
  return classifyArgv(tool, selectors).map((result) => ({ ...result, api: "openssl genpkey" }));
}
