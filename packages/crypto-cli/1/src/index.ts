/**
 * Ported from the PQC prototype's command-line scan. The tool and option names are the documented
 * command lines of each tool.
 */
/** One command line that signs, verifies, generates or imports a key. */
export interface CommandUse {
  file: string;
  line: number;
  tool: string;
  api: string;
  operation: string;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  function: string;
  proposed: "confirmable" | "needs_validation";
  blockers: string[];
}
/** Build scripts and CI files: the only files whose lines are read as commands. */
export const COMMAND_FILE = /(^|\/)((GNU)?[Mm]akefile|[Jj]ustfile|Dockerfile(\.[^/]*)?|[^/]*\.(sh|bash|zsh|mk|ya?ml|ps1|dockerfile))$/;
/** Curve names as these tools spell them. */
const CMD_CURVE: Record<string, { parameters: string; key_bits: number }> = {
  prime256v1: { parameters: "P-256", key_bits: 256 },
  secp256r1: { parameters: "P-256", key_bits: 256 },
  "P-256": { parameters: "P-256", key_bits: 256 },
  secp384r1: { parameters: "P-384", key_bits: 384 },
  "P-384": { parameters: "P-384", key_bits: 384 },
  secp521r1: { parameters: "P-521", key_bits: 521 },
  "P-521": { parameters: "P-521", key_bits: 521 },
  secp256k1: { parameters: "secp256k1", key_bits: 256 },
};
/**
 * Signing, key generation and verification done by command-line tools (openssl, ssh-keygen,
 * minisign, cosign, gpg, codesign, GitHub actions) in one build script or CI file. A text match
 * on one logical line: there is no semantic lookup for shell, Make or YAML, and the record says
 * so by being a command record.
 */
export function scanCommands(file: string, text: string): CommandUse[] {
  if (!COMMAND_FILE.test(file)) return [];
  const out: CommandUse[] = [];
  const add = (line: number, x: Partial<CommandUse> & { tool: string; api: string; operation: string }) => {
    const u: CommandUse = { file, line, family: "unknown", algorithm: null, parameters: null, key_bits: null, function: /sign|verify|keygen|cert/.test(x.operation) ? "signature" : "other", proposed: "needs_validation", blockers: [], ...x };
    if (u.family !== "unknown" && u.algorithm && typeof u.key_bits === "number") u.proposed = "confirmable";
    else if (!u.blockers.length) u.blockers.push(u.family === "unknown" ? "the command does not name the algorithm: the key or the tool's default decides" : "key size is not on the command line");
    out.push(u);
  };
  const ec = (curve: string | undefined, what: string) => {
    const c = curve ? CMD_CURVE[curve] : undefined;
    return c ? { family: "ECDSA", algorithm: `${what} ${c.parameters}`, ...c } : { family: "ECDSA", algorithm: what, blockers: ["curve is not a known name on the command line"] };
  };
  /** A command continued with a trailing backslash is one logical line, reported at its first line. */
  const logical: { line: number; text: string }[] = [];
  const rawLines = text.split(/\r?\n/);
  for (let i = 0; i < rawLines.length; i++) {
    const start = i;
    let t = rawLines[i];
    while (/\\\s*$/.test(rawLines[i]) && i + 1 < rawLines.length && i - start < 30) t = t.replace(/\\\s*$/, " ") + rawLines[++i].trim();
    logical.push({ line: start + 1, text: t });
  }
  /** Key files a keygen line writes (`-out FILE`), so a later `-key FILE` in the same script takes its algorithm. */
  const keyFiles = new Map<string, Partial<CommandUse>>();
  const fileArg = (rest: string, flags: string) => new RegExp("(?:^|\\s)-(?:" + flags + ")\\s+(\\S+)").exec(rest)?.[1] ?? null;
  const hasFlag = (rest: string, flags: string) => new RegExp("(?:^|\\s)-(?:" + flags + ")(?=\\s|$)").test(rest);
  logical.forEach(({ line, text: raw }) => {
    const l = raw.trim();
    if (!l || l.startsWith("#") || l.startsWith("//") || raw.length > 4000) return;
    let m: RegExpExecArray | null;
    const re = /(?<![\w./-])openssl\s+(genrsa|genpkey|ecparam|req|ca|x509|dgst|pkeyutl|rsautl|dhparam|gendsa|cms|smime|ts)\b([^|;&]*)/g;
    while ((m = re.exec(l))) {
      const [, sub, rest] = m;
      const api = `openssl ${sub}`;
      if (hasFlag(rest, "help")) continue;
      const before = out.length;
      if (sub === "genrsa") {
        const bits = /(?:^|\s)(\d{3,5})\s*$/.exec(rest.replace(/\s+-out\s+\S+/, "").trim())?.[1] ?? /\s(\d{4})(\s|$)/.exec(rest)?.[1];
        add(line, { tool: "openssl", api, operation: "keygen", family: "RSA", algorithm: "RSA key pair", key_bits: bits ? Number(bits) : null, function: "other" });
      } else if (sub === "ecparam") {
        if (!hasFlag(rest, "genkey")) continue;
        add(line, { tool: "openssl", api, operation: "keygen", function: "other", ...ec(/-name\s+([\w-]+)/.exec(rest)?.[1], "EC key pair") });
      } else if (sub === "genpkey") {
        if (hasFlag(rest, "genparam")) continue;
        const alg = fileArg(rest, "algorithm")?.toLowerCase();
        const bits = /rsa_keygen_bits:(\d+)/.exec(rest)?.[1];
        const curve = /ec_paramgen_curve:([\w-]+)/.exec(rest)?.[1];
        if (alg === "rsa" || alg === "rsa-pss") add(line, { tool: "openssl", api, operation: "keygen", family: "RSA", algorithm: alg === "rsa-pss" ? "RSA-PSS key pair" : "RSA key pair", key_bits: bits ? Number(bits) : null, function: "other" });
        else if (alg === "ec") add(line, { tool: "openssl", api, operation: "keygen", function: "other", ...ec(curve, "EC key pair") });
        else if (alg === "ed25519") add(line, { tool: "openssl", api, operation: "keygen", family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256 });
        else if (alg === "x25519") add(line, { tool: "openssl", api, operation: "keygen", family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" });
        else add(line, { tool: "openssl", api, operation: "keygen", function: "other" });
      } else if (sub === "req") {
        const nk = fileArg(rest, "newkey");
        const supplied = fileArg(rest, "key");
        const made = keyFiles.get(supplied ?? "");
        const x509 = hasFlag(rest, "x509");
        if (hasFlag(rest, "verify")) add(line, { tool: "openssl", api, operation: "verify", blockers: ["the CSR carries its public key and signature algorithm"] });
        if (!nk && !x509 && !hasFlag(rest, "new")) continue;
        const rsa = !supplied && nk && /^(?:rsa(?::(\d+))?|(\d+))$/i.exec(nk);
        if (rsa) add(line, { tool: "openssl", api, operation: x509 ? "sign" : "keygen", family: "RSA", algorithm: "RSA", key_bits: Number(rsa[1] ?? rsa[2]) || null });
        else if (made) add(line, { tool: "openssl", api: api + " (key file generated in this script)", operation: "sign", family: made.family, algorithm: made.algorithm?.replace(/ key pair/, ""), parameters: made.parameters ?? null, key_bits: made.key_bits ?? null });
        else add(line, { tool: "openssl", api, operation: "sign", blockers: ["certificate request or self-signed certificate: the key passed with -key decides the algorithm"] });
      } else if (sub === "ca" || sub === "x509") {
        if (sub === "x509" && !hasFlag(rest, "key|signkey|CA")) continue;
        if (sub === "ca" && hasFlag(rest, "revoke|status|updatedb") && !hasFlag(rest, "gencrl|in|infiles|ss_cert")) continue;
        const made = keyFiles.get(fileArg(rest, sub === "ca" ? "keyfile" : "key|CAkey|signkey") ?? "");
        if (made) add(line, { tool: "openssl", api: api + " (key file generated in this script)", operation: "sign", family: made.family, algorithm: made.algorithm?.replace(/ key pair/, ""), parameters: made.parameters ?? null, key_bits: made.key_bits ?? null });
        else add(line, { tool: "openssl", api, operation: "sign", blockers: ["certificate issuance: the CA key (named in the command or in the openssl config file) decides the algorithm"] });
      } else if (sub === "dgst" || sub === "pkeyutl" || sub === "rsautl" || sub === "cms" || sub === "smime" || sub === "ts") {
        const op = hasFlag(rest, "verify|verifyrecover|prverify") ? "verify"
          : hasFlag(rest, "sign|resign") || (sub === "ts" && hasFlag(rest, "reply") && !!fileArg(rest, "queryfile")) ? "sign"
          : hasFlag(rest, "encrypt") ? "encrypt" : hasFlag(rest, "decrypt") ? "decrypt" : null;
        if (!op) continue;
        const keyFlags = sub === "dgst" ? "sign|verify|prverify" : sub === "cms" || sub === "smime" ? "inkey|signer" : "inkey";
        const made = keyFiles.get(fileArg(rest, keyFlags) ?? "");
        add(line, { tool: "openssl", api, operation: op, ...(sub === "rsautl" ? { family: "RSA", algorithm: "RSA" } : made ? { family: made.family, algorithm: made.algorithm?.replace(/ key pair/, ""), parameters: made.parameters ?? null, key_bits: made.key_bits ?? null } : {}) });
      } else if (sub === "dhparam") {
        const bits = /(?:^|\s)(\d{3,5})\s*$/.exec(rest)?.[1];
        if (bits || hasFlag(rest, "2|3|5")) add(line, { tool: "openssl", api, operation: "keygen", family: "DH", algorithm: "Diffie-Hellman parameters", key_bits: bits ? Number(bits) : null, function: "key_exchange" });
      } else if (sub === "gendsa") add(line, { tool: "openssl", api, operation: "keygen", family: "DSA", algorithm: "DSA key pair" });
      const last = out[out.length - 1];
      const outFile = fileArg(rest, sub === "req" ? "keyout" : "out");
      if (out.length > before && last.operation === "keygen" && outFile && last.family !== "unknown" && sub !== "dhparam") keyFiles.set(outFile, last);
    }
    if ((m = /(?<![\w./-])ssh-keygen\b([^|;&]*)/.exec(l))) {
      const rest = m[1];
      const mode = fileArg(rest, "Y");
      if (mode === "sign" || mode === "verify") add(line, { tool: "ssh-keygen", api: `ssh-keygen -Y ${mode}`, operation: mode });
      else if (!mode && hasFlag(rest, "s") && !hasFlag(rest, "k|Q")) add(line, { tool: "ssh-keygen", api: "ssh-keygen -s", operation: "sign" });
      else if (!mode && hasFlag(rest, "t|b|f|N") && !hasFlag(rest, "p|c|l|L|y|e|i|F|H|R|K|k|Q|M|r|B|D")) {
        const t = fileArg(rest, "t")?.toLowerCase();
        const b = fileArg(rest, "b");
        const bits = b && /^\d+$/.test(b) ? Number(b) : null;
        if (t === "ed25519") add(line, { tool: "ssh-keygen", api: "ssh-keygen -t ed25519", operation: "keygen", family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256 });
        else if (t === "rsa") add(line, { tool: "ssh-keygen", api: "ssh-keygen -t rsa", operation: "keygen", family: "RSA", algorithm: "RSA", key_bits: bits });
        else if (t === "ecdsa" && (bits === 256 || bits === 384 || bits === 521)) add(line, { tool: "ssh-keygen", api: "ssh-keygen -t ecdsa", operation: "keygen", family: "ECDSA", algorithm: `ECDSA P-${bits}`, parameters: `P-${bits}`, key_bits: bits });
        else if (t === "ecdsa") add(line, { tool: "ssh-keygen", api: "ssh-keygen -t ecdsa", operation: "keygen", family: "ECDSA", algorithm: "ECDSA", blockers: ["no supported ECDSA curve size is literal on the command line"] });
        else add(line, { tool: "ssh-keygen", api: "ssh-keygen", operation: "keygen" });
      }
    }
    const minisign = /(?<![\w./-])minisign\s+([^|;&]*)/.exec(l);
    const rsign = /(?<![\w./-])rsign\s+(generate|sign|verify)(?=\s|$|[|;&])/.exec(l);
    const miniMode = minisign && /(?:^|\s)-([GSV])(?:[a-z]*)(?=\s|$)/.exec(minisign[1])?.[1];
    if (miniMode || rsign) {
      const op = miniMode === "G" || rsign?.[1] === "generate" ? "keygen" : miniMode === "S" || rsign?.[1] === "sign" ? "sign" : "verify";
      const tool = miniMode ? "minisign" : "rsign";
      add(line, { tool, api: `${tool} ${op}`, operation: op, family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519 (minisign)", key_bits: 256 });
    }
    if ((m = /(?<![\w./-])cosign\s+(sign-blob|verify-blob|sign|verify|attest|verify-attestation|generate-key-pair)(?=\s|$|[|;&])/.exec(l))) add(line, { tool: "cosign", api: `cosign ${m[1]}`, operation: /verify/.test(m[1]) ? "verify" : /generate/.test(m[1]) ? "keygen" : "sign" });
    if ((m = /(?<![\w./-])gpg2?\b[^|;&]*?\s(--detach-sign|--clearsign|--clear-sign|--sign|--verify|--(?:gen|generate|full-gen|full-generate|quick-gen|quick-generate)-key|-s|--import)(?=\s|$|[|;&])/.exec(l))) add(line, { tool: "gpg", api: `gpg ${m[1]}`, operation: /verify/.test(m[1]) ? "verify" : /gen/.test(m[1]) ? "keygen" : /import/.test(m[1]) ? "key-import" : "sign" });
    if ((m = /(?<![\w./-])(signtool|apksigner)(?:\.exe)?\s+(sign|verify)(?=\s|$|[|;&])/.exec(l))) add(line, { tool: m[1], api: m[1], operation: m[2] });
    if ((m = /(?<![\w./-])jarsigner\b([^|;&]*)/.exec(l)) && m[1].trim() && !hasFlag(m[1], "help|-help|h|\\?|version|-version")) {
      add(line, { tool: "jarsigner", api: "jarsigner", operation: hasFlag(m[1], "verify") ? "verify" : "sign" });
    }
    if ((m = /(?<![\w./-])codesign\b([^|;&]*)/.exec(l))) {
      const rest = m[1];
      const sign = fileArg(rest, "-sign|s");
      if (sign && !/^["']?-["']?$/.test(sign)) add(line, { tool: "codesign", api: "codesign", operation: "sign" });
      else if (!sign && !hasFlag(rest, "-display|d|d[v]+|[v]+d|-remove-signature") && hasFlag(rest, "-verify|v")) add(line, { tool: "codesign", api: "codesign", operation: "verify" });
    }
    if ((m = /(?<![\w./-])gitsign\b([^|;&]*)/.exec(l)) && !hasFlag(m[1], "-version|-help|h")) {
      const rest = m[1];
      const op = hasFlag(rest, "-sign|s|-detach-sign|-detached-sign|b") ? "sign"
        : hasFlag(rest, "-verify|v") || /^\s+verify(?:-tag)?(?:\s|$)/.test(rest) ? "verify" : null;
      if (op) add(line, { tool: "gitsign", api: "gitsign", operation: op });
    }
    if ((m = /(?<![\w./-])security\s+import\s+[^|;&]*?\.(p12|pfx|cer)["']?(?=\s|$|[|;&])/i.exec(l))) {
      add(line, { tool: "security", api: "security import", operation: m[1].toLowerCase() === "cer" ? "cert-import" : "other", blockers: ["the imported file determines the certificate or key material and algorithm"] });
    }
    if (/\bnpm\s+publish\b[^|;&]*\s--provenance(?:=true)?(?=\s|$|[|;&])/.test(l) && !/\bnpm\s+publish\b[^|;&]*\s(?:--provenance=false|--no-provenance)(?=\s|$|[|;&])/.test(l)) {
      add(line, { tool: "npm", api: "npm publish --provenance", operation: "sign", blockers: ["the provenance signer and its algorithm depend on the npm/Sigstore implementation, not this option"] });
    }
    if (/\bgh\s+(?:attestation|at)\s+verify(?=\s|$|[|;&])/.test(l)) add(line, { tool: "gh", api: "gh attestation", operation: "verify", blockers: ["the attestation bundle contains the signer and algorithm"] });
    if ((m = /\buses:\s*["']?(actions\/attest-build-provenance|actions\/attest|actions\/create-github-app-token|tibdex\/github-app-token|sigstore\/gh-action-sigstore-python|slsa-framework\/slsa-github-generator\/\.github\/workflows\/generator_generic_slsa3\.yml)@/.exec(l))) {
      const app = /app-token/.test(m[1]);
      add(line, { tool: "github-action", api: `uses: ${m[1]}`, operation: app ? "jwt-sign" : "sign", ...(app ? { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-256", blockers: ["GitHub App authentication JWT is RS256; the key size is not in code"] } : { blockers: ["this invocation does not specify the action's signing algorithm"] }) });
    }
  });
  return out;
}

/**
 * Tool model: command lines of crypto tools in scripts and CI.
 *
 * ```ts
 * const commands = cryptoCli().commands(file.path, file.text);
 * ```
 */
export function cryptoCli() {
  return {
    /** Command records in one file; empty for a file that is not a script or CI file. */
    commands: scanCommands,
    /** Whether a path is a script or CI file whose lines are read. */
    isCommandFile: (path: string): boolean => COMMAND_FILE.test(path),
  };
}

export default cryptoCli;
