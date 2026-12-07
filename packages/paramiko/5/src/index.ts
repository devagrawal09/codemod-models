import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const ecdsa = (parameters: string, key_bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits, function: "signature" });
const RSA: Asset = { family: "RSA", algorithm: "RSA", key_bits: null, function: "signature" };
const ECDSA: Asset = { family: "ECDSA", algorithm: "ECDSA", key_bits: null, function: "signature" };
const ED25519: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };

/** The curves `ECDSAKey` supports (ecdsakey.py:103-109): cryptography's curve classes, or `bits=`. */
export const ECDSA_CURVES: AssetTable = { SECP256R1: ecdsa("P-256", 256), SECP384R1: ecdsa("P-384", 384), SECP521R1: ecdsa("P-521", 521) };
export const ECDSA_BITS: AssetTable = { "256": ecdsa("P-256", 256), "384": ecdsa("P-384", 384), "521": ecdsa("P-521", 521) };

/** paramiko's own SSH algorithm names for `sign_ssh_data(data, algorithm)` on an RSA key (`RSAKey.HASHES`, rsakey.py:42-47; SHA-1 `ssh-rsa` signing is gone). */
export const RSA_SIG_NAMES: AssetTable = {
  "rsa-sha2-512": { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-512", key_bits: null, function: "signature" },
  "rsa-sha2-256": { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-256", key_bits: null, function: "signature" },
  "rsa-sha2-512-cert-v01@openssh.com": { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-512", key_bits: null, function: "signature" },
  "rsa-sha2-256-cert-v01@openssh.com": { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-256", key_bits: null, function: "signature" },
};

/** Key classes, by every path paramiko exports them under. */
const CLASSES: { paths: string[]; asset: Asset; sign: CryptoOp["algorithm"]; note?: string }[] = [
  { paths: ["RSAKey", "rsakey.RSAKey"], asset: RSA, sign: [{ from: p(1, "algorithm"), names: RSA_SIG_NAMES }, { absent: [p(1, "algorithm")], default: RSA_SIG_NAMES["rsa-sha2-512"]! as Asset, note: "no algorithm: rsa-sha2-512 (rsakey.py:134-140)" }, { fromMaker: true }, { fixed: RSA }], note: "the key decides the size" },
  { paths: ["ECDSAKey", "ecdsakey.ECDSAKey"], asset: ECDSA, sign: [{ fromMaker: true }, { fixed: ECDSA }], note: "the key's curve decides (P-256, P-384 or P-521)" },
  { paths: ["Ed25519Key", "ed25519key.Ed25519Key"], asset: ED25519, sign: [{ fixed: ED25519 }] },
];
const MAKERS = ["", ".from_private_key_file", ".from_private_key"];

const keyOps = (): CryptoOp[] =>
  CLASSES.flatMap((c) =>
    c.paths.flatMap((path) => {
      const makers = [...MAKERS.map((m) => `${path}${m}`), ...(c.asset === ED25519 ? [] : [`${path}.generate`])];
      return [
        ...MAKERS.map((m): CryptoOp => ({ api: `${path}${m}`, operation: "key-import", function: "signature", protocol: "SSH", algorithm: [{ fixed: c.asset }], ...(c.note ? { note: c.note } : {}) })),
        ...[`${path}()`, ...makers.map((m) => `${m}()`)].filter((r, i, all) => all.indexOf(r) === i).flatMap((r): CryptoOp[] => [
          { api: `${r}.sign_ssh_data`, operation: "sign", function: "signature", protocol: "SSH", algorithm: c.sign, payload: p(0, "data"), ...(c.note ? { note: c.note } : {}) },
          { api: `${r}.verify_ssh_sig`, operation: "verify", function: "signature", protocol: "SSH", algorithm: c.asset === ED25519 ? [{ fixed: ED25519 }] : [{ fromMaker: true }, { fixed: c.asset }], payload: p(0, "data"), ...(c.note ? { note: c.note } : {}) },
        ]),
      ];
    }),
  );

/** Key exchange is negotiated with the peer: paramiko's preference order (transport.py:215-226). */
const KEX_NOTE = "negotiated with the peer. paramiko prefers mlkem768x25519-sha256 (when cryptography provides ML-KEM), then curve25519-sha256@libssh.org, ecdh-sha2-nistp256/384/521, diffie-hellman-group16-sha512, group-exchange-sha256, group14-sha256; `disabled_algorithms={\"kex\": [...]}` removes some";

const SECURITY: LibrarySecurity = {
  library: { name: "paramiko", ecosystem: "pypi", modules: ["paramiko"], modeledFor: "5.x" },
  types: { "RSAKey()": ["RSAKey"], "ECDSAKey()": ["ECDSAKey"], "Ed25519Key()": ["Ed25519Key"], "PKey()": ["PKey"], "SSHClient()": ["SSHClient"], "Transport()": ["Transport"] },
  crypto: [
    ...["RSAKey.generate", "rsakey.RSAKey.generate"].map((api): CryptoOp => ({ api, operation: "keygen", function: "signature", protocol: "SSH", algorithm: [{ fixed: RSA }], keySize: p(0, "bits"), note: "no default: bits is required (rsakey.py:179)" })),
    ...["ECDSAKey.generate", "ecdsakey.ECDSAKey.generate"].map((api): CryptoOp => ({
      api,
      operation: "keygen",
      function: "signature",
      protocol: "SSH",
      algorithm: [{ from: p(2, "bits"), names: ECDSA_BITS }, { from: p(0, "curve"), names: ECDSA_CURVES }, { absent: [p(0, "curve"), p(2, "bits")], default: ECDSA_CURVES["SECP256R1"]! as Asset, note: "curve defaults to ec.SECP256R1() (ecdsakey.py:254)" }],
      note: "bits (256, 384, 521) wins over curve; neither is in reach",
    })),
    ...["PKey.from_path", "pkey.PKey.from_path", "PKey.from_type_string", "pkey.PKey.from_type_string"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", protocol: "SSH", algorithm: [{ fromKey: true }], note: "the key file's type decides (RSA, ECDSA or Ed25519)" })),
    ...["PKey()", "PKey.from_path()", "pkey.PKey.from_path()", "PKey.from_type_string()", "pkey.PKey.from_type_string()"].flatMap((r): CryptoOp[] => [
      { api: `${r}.sign_ssh_data`, operation: "sign", function: "signature", protocol: "SSH", algorithm: [{ fromMaker: true }], payload: p(0, "data"), note: "the key file's type decides" },
      { api: `${r}.verify_ssh_sig`, operation: "verify", function: "signature", protocol: "SSH", algorithm: [{ fromMaker: true }], payload: p(0, "data"), note: "the key's type decides" },
    ]),
    ...keyOps(),
    ...["SSHClient().connect", "client.SSHClient().connect"].map((api): CryptoOp => ({ api, operation: "key-agreement", function: "key_exchange", protocol: "SSH", key: p(4, "pkey"), note: KEX_NOTE })),
    ...["Transport", "transport.Transport"].map((api): CryptoOp => ({ api, operation: "key-agreement", function: "key_exchange", protocol: "SSH", note: KEX_NOTE })),
    ...["Transport().connect", "Transport().start_client", "Transport().start_server"].map((api): CryptoOp => ({ api, operation: "key-agreement", function: "key_exchange", protocol: "SSH", note: KEX_NOTE })),
  ],
  inert: ["SFTPClient", "SFTP", "SFTPServer", "SFTPAttributes", "SFTPHandle", "SFTPServerInterface", "SFTPFile", "Message", "Channel", "SSHConfig", "SSHException", "AuthenticationException", "BadHostKeyException", "AutoAddPolicy", "RejectPolicy", "WarningPolicy", "MissingHostKeyPolicy", "HostKeys", "Agent", "AgentKey", "ProxyCommand", "ServerInterface", "SubsystemHandler", "SSHClient"],
};

/**
 * paramiko 5: SSH keys (RSA, ECDSA, Ed25519) and their `sign_ssh_data` / `verify_ssh_sig`, and SSH
 * connections, whose key exchange is negotiated (ML-KEM-768 + X25519 first when available).
 * `RSAKey.generate(bits)` has no default size; `ECDSAKey.generate()` defaults to P-256.
 */
export function paramiko() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default paramiko;
