import type { Arg, Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const p = (arg: number, option: string): Arg => ({ arg, option });
const rsa = (bits: number): Asset => ({ family: "RSA", algorithm: "RSA", key_bits: bits, function: "signature" });
const ecdsa = (parameters: string, key_bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA ${parameters}`, parameters, key_bits, function: "signature" });
const ed = (name: string, bits: number): Asset => ({ family: "EdDSA", algorithm: name, parameters: name, key_bits: bits, function: "signature" });

/** Algorithms `generate_private_key` documents (`public_key.py:3066-3085`). */
export const ASYNCSSH_KEY_ALGS: AssetTable = {
  "ssh-rsa": rsa(2048),
  "ssh-dss": { family: "DSA", algorithm: "DSA", key_bits: 1024, function: "signature" },
  "ecdsa-sha2-nistp256": ecdsa("P-256", 256),
  "ecdsa-sha2-nistp384": ecdsa("P-384", 384),
  "ecdsa-sha2-nistp521": ecdsa("P-521", 521),
  "ecdsa-sha2-1.3.132.0.10": ecdsa("secp256k1", 256),
  "ssh-ed25519": ed("Ed25519", 256),
  "ssh-ed448": ed("Ed448", 448),
  "sk-ecdsa-sha2-nistp256@openssh.com": ecdsa("P-256", 256),
  "sk-ssh-ed25519@openssh.com": ed("Ed25519", 256),
};

const HYBRID: Asset = { family: "ML-KEM", algorithm: "X25519MLKEM768", parameters: "X25519+ML-KEM-768", key_bits: null, function: "key_exchange" };

const KEX_NOTE = "negotiated with the peer. With kex_algs omitted, asyncssh's default list starts with mlkem768x25519-sha256 when ML-KEM and Curve25519 are available, then mlkem768nistp256-sha256, mlkem1024nistp384-sha384, sntrup761x25519-sha512, curve25519-sha256 (kex_dh.py:755-775). Passing kex_algs replaces that list";

const SECURITY: LibrarySecurity = {
  library: { name: "asyncssh", ecosystem: "pypi", modules: ["asyncssh"], modeledFor: "2.x" },
  types: { "SSHClientConnection()": ["SSHClientConnection"], "public_key.SSHKey()": ["SSHKey"] },
  crypto: [
    { api: "generate_private_key", operation: "keygen", function: "signature", protocol: "SSH", algorithm: [{ from: p(0, "alg_name"), names: ASYNCSSH_KEY_ALGS }], keySize: { arg: -1, option: "key_size" }, note: "alg_name is required. ssh-rsa defaults to 2048 bits and exponent 65537 when key_size is omitted (public_key.py:3076-3079); ssh-dss is fixed at 1024" },
    { api: "public_key.generate_private_key", operation: "keygen", function: "signature", protocol: "SSH", algorithm: [{ from: p(0, "alg_name"), names: ASYNCSSH_KEY_ALGS }], keySize: { arg: -1, option: "key_size" }, note: "same as generate_private_key" },
    ...["import_private_key", "read_private_key", "import_public_key", "read_public_key", "public_key.import_private_key", "public_key.read_private_key"].map((api): CryptoOp => ({ api, operation: "key-import", function: "signature", protocol: "SSH", algorithm: [{ fromKey: true }], note: "the key file's type decides" })),
    ...["public_key.SSHKey().sign", "public_key.SSHKey().sign_ssh", "public_key.SSHKey().sign_raw"].map((api): CryptoOp => ({ api, operation: "sign", function: "signature", protocol: "SSH", algorithm: [{ fromMaker: true }], payload: p(0, "data"), note: "the key's algorithm decides" })),
    { api: "connect", operation: "key-agreement", function: "key_exchange", protocol: "SSH", algorithm: [{ from: { arg: -1, option: "kex_algs" }, names: { "mlkem768x25519-sha256": HYBRID } }, { absent: [{ arg: -1, option: "kex_algs" }], default: HYBRID, note: "kex_algs defaults to () , which selects the library list; the first entry is mlkem768x25519-sha256 when available (connection.py:8309, kex_dh.py:755-758)" }], key: { arg: -1, option: "client_keys" }, note: KEX_NOTE },
  ],
  inert: ["SSHClient", "SSHClientConnection", "SSHServer", "SFTPClient", "connect_reverse", "listen"],
};

/**
 * asyncssh 2. `generate_private_key(alg_name)` makes an SSH key; `ssh-rsa` is 2048 bits unless
 * `key_size` is passed. `connect()` with no `kex_algs` negotiates, preferring
 * `mlkem768x25519-sha256` (ML-KEM-768 + X25519) when the installed cryptography can do ML-KEM.
 */
export function asyncssh() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default asyncssh;
