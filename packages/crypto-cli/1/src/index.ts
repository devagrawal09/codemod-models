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
  logical.forEach(({ line, text: raw }) => {
    const l = raw.trim();
    if (!l || l.startsWith("#") || l.startsWith("//") || raw.length > 4000) return;
    let m: RegExpExecArray | null;
    const re = /(?<![\w./-])openssl\s+(genrsa|genpkey|ecparam|req|ca|x509|dgst|pkeyutl|rsautl|dhparam|gendsa|cms|smime|ts)\b([^|;&]*)/g;
    while ((m = re.exec(l))) {
      const [, sub, rest] = m;
      const api = `openssl ${sub}`;
      if (sub === "genrsa") {
        const bits = /(?:^|\s)(\d{3,5})\s*$/.exec(rest.replace(/\s+-out\s+\S+/, "").trim())?.[1] ?? /\s(\d{4})(\s|$)/.exec(rest)?.[1];
        add(line, { tool: "openssl", api, operation: "keygen", family: "RSA", algorithm: "RSA key pair", key_bits: bits ? Number(bits) : null, function: "other" });
      } else if (sub === "ecparam") {
        if (!/-genkey/.test(rest) && !/-name/.test(rest)) continue;
        add(line, { tool: "openssl", api, operation: "keygen", function: "other", ...ec(/-name\s+([\w-]+)/.exec(rest)?.[1], "EC key pair") });
      } else if (sub === "genpkey") {
        const alg = /-algorithm\s+([\w-]+)/.exec(rest)?.[1]?.toLowerCase();
        const bits = /rsa_keygen_bits:(\d+)/.exec(rest)?.[1];
        const curve = /ec_paramgen_curve:([\w-]+)/.exec(rest)?.[1];
        if (alg === "rsa" || alg === "rsa-pss") add(line, { tool: "openssl", api, operation: "keygen", family: "RSA", algorithm: "RSA key pair", key_bits: bits ? Number(bits) : null, function: "other" });
        else if (alg === "ec") add(line, { tool: "openssl", api, operation: "keygen", function: "other", ...ec(curve, "EC key pair") });
        else if (alg === "ed25519") add(line, { tool: "openssl", api, operation: "keygen", family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256 });
        else if (alg === "x25519") add(line, { tool: "openssl", api, operation: "keygen", family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" });
        else add(line, { tool: "openssl", api, operation: "keygen", function: "other" });
      } else if (sub === "req") {
        const nk = /-newkey\s+(rsa|ec):?([\w-]*)/.exec(rest);
        const made = keyFiles.get(fileArg(rest, "key|signkey") ?? "");
        if (nk?.[1] === "rsa") add(line, { tool: "openssl", api, operation: /-x509/.test(rest) ? "sign" : "keygen", family: "RSA", algorithm: "RSA", key_bits: /^\d+$/.test(nk[2]) ? Number(nk[2]) : null });
        else if (made) add(line, { tool: "openssl", api: api + " (key file generated in this script)", operation: "sign", family: made.family, algorithm: made.algorithm?.replace(/ key pair/, ""), parameters: made.parameters ?? null, key_bits: made.key_bits ?? null });
        else add(line, { tool: "openssl", api, operation: "sign", blockers: ["certificate request or self-signed certificate: the key passed with -key decides the algorithm"] });
      } else if (sub === "ca" || sub === "x509") {
        if (sub === "x509" && !/-(req|signkey|CA|CAkey)\b/.test(rest)) continue;
        const made = keyFiles.get(fileArg(rest, "keyfile|CAkey|signkey") ?? "");
        if (made) add(line, { tool: "openssl", api: api + " (key file generated in this script)", operation: "sign", family: made.family, algorithm: made.algorithm?.replace(/ key pair/, ""), parameters: made.parameters ?? null, key_bits: made.key_bits ?? null });
        else add(line, { tool: "openssl", api, operation: "sign", blockers: ["certificate issuance: the CA key (named in the command or in the openssl config file) decides the algorithm"] });
      } else if (sub === "dgst" || sub === "pkeyutl" || sub === "rsautl" || sub === "cms" || sub === "smime" || sub === "ts") {
        const op = /-verify|-verifyrecover|-prverify/.test(rest) ? "verify" : /-sign\b/.test(rest) ? "sign" : /-encrypt/.test(rest) ? "encrypt" : /-decrypt/.test(rest) ? "decrypt" : null;
        if (!op) continue;
        const made = keyFiles.get(fileArg(rest, "sign|inkey|signer|verify") ?? "");
        add(line, { tool: "openssl", api, operation: op, ...(sub === "rsautl" ? { family: "RSA", algorithm: "RSA" } : made ? { family: made.family, algorithm: made.algorithm?.replace(/ key pair/, ""), parameters: made.parameters ?? null, key_bits: made.key_bits ?? null } : {}) });
      } else if (sub === "dhparam") add(line, { tool: "openssl", api, operation: "keygen", family: "DH", algorithm: "Diffie-Hellman parameters", key_bits: Number(/(\d{4})\s*$/.exec(rest.trim())?.[1]) || null, function: "key_exchange" });
      else if (sub === "gendsa") add(line, { tool: "openssl", api, operation: "keygen", family: "DSA", algorithm: "DSA key pair" });
      const last = out[out.length - 1];
      const outFile = fileArg(rest, "out");
      if (last && last.line === line && last.operation === "keygen" && outFile && last.family !== "unknown") keyFiles.set(outFile, last);
    }
    if ((m = /(?<![\w./-])ssh-keygen\b([^|;&]*)/.exec(l)) && /\s-t\s|\s-b\s|\s-f\s|\s-N\s/.test(m[1])) {
      const t = /-t\s+([\w-]+)/.exec(m[1])?.[1]?.toLowerCase();
      const b = /-b\s+(\d+)/.exec(m[1])?.[1];
      if (t === "ed25519") add(line, { tool: "ssh-keygen", api: "ssh-keygen -t ed25519", operation: "keygen", family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256 });
      else if (t === "rsa") add(line, { tool: "ssh-keygen", api: "ssh-keygen -t rsa", operation: "keygen", family: "RSA", algorithm: "RSA", key_bits: b ? Number(b) : null });
      else if (t === "ecdsa") add(line, { tool: "ssh-keygen", api: "ssh-keygen -t ecdsa", operation: "keygen", family: "ECDSA", algorithm: `ECDSA P-${b ?? "256"}`, parameters: `P-${b ?? "256"}`, key_bits: b ? Number(b) : null });
      else add(line, { tool: "ssh-keygen", api: "ssh-keygen", operation: "keygen" });
    }
    if ((m = /(?<![\w./-])(minisign|rsign)\s+(?:\w+\s+)?-?-?([GSV]|generate|sign|verify)\b/.exec(l))) {
      const op = /^(G|generate)$/.test(m[2]) ? "keygen" : /^(S|sign)$/.test(m[2]) ? "sign" : "verify";
      add(line, { tool: m[1], api: `${m[1]} ${op}`, operation: op, family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519 (minisign)", key_bits: 256 });
    }
    if ((m = /(?<![\w./-])cosign\s+(sign-blob|verify-blob|sign|verify|attest|verify-attestation|generate-key-pair)\b/.exec(l))) add(line, { tool: "cosign", api: `cosign ${m[1]}`, operation: /verify/.test(m[1]) ? "verify" : /generate/.test(m[1]) ? "keygen" : "sign" });
    if ((m = /(?<![\w./-])gpg2?\b[^|;&]*?(--detach-sign|--clearsign|--sign\b|--verify|--gen-key|--full-generate-key|--quick-generate-key|\s-s\b|--import\b)/.exec(l))) add(line, { tool: "gpg", api: `gpg ${m[1].trim()}`, operation: /verify/.test(m[1]) ? "verify" : /gen/.test(m[1]) ? "keygen" : /import/.test(m[1]) ? "key-import" : "sign" });
    if ((m = /(?<![\w./-])(codesign|signtool|jarsigner|apksigner|gitsign)\b([^|;&]*)/.exec(l)) && (m[1] !== "codesign" || /(--sign|\s-s\s|--verify|\s-v)/.test(m[2]))) {
      if (!(m[1] === "codesign" && /(--sign|-s)\s+-(\s|$)/.test(m[2]))) add(line, { tool: m[1], api: m[1], operation: /verify|\s-v/.test(m[2]) && !/--sign|\s-s\s/.test(m[2]) ? "verify" : "sign" });
    }
    if ((m = /(?<![\w./-])security\s+import\b[^|;&]*\.(p12|pfx|cer)/.exec(l))) add(line, { tool: "security", api: "security import", operation: "key-import" });
    if (/\bnpm\s+publish\b[^|;&]*--provenance|\bgh\s+attestation\s+(verify|sign)\b/.test(l)) add(line, { tool: /npm/.test(l) ? "npm" : "gh", api: /npm/.test(l) ? "npm publish --provenance" : "gh attestation", operation: /verify/.test(l) ? "verify" : "sign", blockers: ["sigstore provenance: the signing algorithm is chosen by the service, not in this repository"] });
    if ((m = /\buses:\s*["']?(actions\/attest-build-provenance|actions\/attest|actions\/create-github-app-token|tibdex\/github-app-token|sigstore\/gh-action-sigstore-python|slsa-framework\/slsa-github-generator[\w/.-]*)@/.exec(l))) {
      const app = /app-token/.test(m[1]);
      add(line, { tool: "github-action", api: `uses: ${m[1]}`, operation: app ? "jwt-sign" : "sign", ...(app ? { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-256", blockers: ["GitHub App JWT is RS256 by GitHub's protocol; the key size is not in code"] } : { blockers: ["the action signs with a service-chosen algorithm"] }) });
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
