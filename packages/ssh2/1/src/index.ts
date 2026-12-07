import type { Asset, AssetTable, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const dh = (bits: number | null): Asset => ({ family: "DH", algorithm: "Diffie-Hellman (SSH)", key_bits: bits, function: "key_exchange" });
const ecdh = (parameters: string, key_bits: number): Asset => ({ family: "ECDH", algorithm: `ECDH ${parameters}`, parameters, key_bits, function: "key_exchange" });
const X25519: Asset = { family: "X25519", algorithm: "X25519", parameters: "X25519", key_bits: 256, function: "key_exchange" };

/** SSH key exchange names ssh2 knows (lib/protocol/constants.js:35-61; RFC 8268 group sizes). No post-quantum method is among them. */
const SSH_KEX: AssetTable = {
  "curve25519-sha256": X25519,
  "curve25519-sha256@libssh.org": X25519,
  "ecdh-sha2-nistp256": ecdh("P-256", 256),
  "ecdh-sha2-nistp384": ecdh("P-384", 384),
  "ecdh-sha2-nistp521": ecdh("P-521", 521),
  "diffie-hellman-group-exchange-sha256": dh(null),
  "diffie-hellman-group-exchange-sha1": dh(null),
  "diffie-hellman-group1-sha1": dh(1024),
  "diffie-hellman-group14-sha1": dh(2048),
  "diffie-hellman-group14-sha256": dh(2048),
  "diffie-hellman-group15-sha512": dh(3072),
  "diffie-hellman-group16-sha512": dh(4096),
  "diffie-hellman-group17-sha512": dh(6144),
  "diffie-hellman-group18-sha512": dh(8192),
};

/** Key types `utils.generateKeyPair` accepts, case-insensitively (lib/keygen.js:22-67). */
const SSH_KEY_TYPES: AssetTable = {
  rsa: { family: "RSA", algorithm: "RSA key pair", key_bits: null, function: "other" },
  ecdsa: { family: "ECDSA", algorithm: "EC key pair", key_bits: null, function: "other" },
  ed25519: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" },
};

const DEFAULT_KEX =
  "without `algorithms.kex` ssh2 offers its default list (lib/protocol/constants.js:35-54): curve25519-sha256@libssh.org, curve25519-sha256 (when Node has X25519), ecdh-sha2-nistp256/384/521, diffie-hellman-group-exchange-sha256, diffie-hellman-group14-sha256, group15/16/17/18-sha512; no post-quantum key exchange. Host key algorithms default to ssh-ed25519, ecdsa-sha2-nistp256/384/521, rsa-sha2-512, rsa-sha2-256, ssh-rsa (constants.js:64-73)";

const KEYGEN_NOTE =
  "the key type is not a literal in reach. No default size: `rsa` and `ecdsa` throw without an integer `bits` (lib/keygen.js:30-44); `ecdsa` bits 256/384/521 pick prime256v1/secp384r1/secp521r1 (keygen.js:46-58); `ed25519` ignores `bits`";

const PARSED_KEY = "the key material read by `utils.parseKey` decides (ssh-rsa, ssh-dss, ssh-ed25519, ecdsa-sha2-nistp256/384/521)";

const connect = (api: string, arg: number, why: string): CryptoOp => ({
  api,
  operation: "tls-config",
  function: "key_exchange",
  protocol: "SSH",
  algorithm: [{ from: { arg, option: ["algorithms", "kex"] }, names: SSH_KEX, list: true }],
  note: `${why}; ${DEFAULT_KEX}`,
});

const agentSign = (api: string): CryptoOp => ({
  api,
  operation: "sign",
  function: "signature",
  protocol: "SSH",
  managed: "ssh-agent",
  algorithm: [{ fromKey: true }],
  key: 0,
  note: "the SSH agent holds the private key; the public key passed in names it, and its type decides",
});

const SECURITY: LibrarySecurity = {
  library: {
    name: "ssh2",
    ecosystem: "npm",
    modules: ["ssh2"],
    modeledFor: "1.x",
  },
  crypto: [
    ...["utils.generateKeyPair", "utils.generateKeyPairSync"].map((api): CryptoOp => ({
      api,
      operation: "keygen",
      function: "other",
      protocol: "SSH",
      algorithm: [{ from: 0, names: SSH_KEY_TYPES }],
      keySize: { arg: 1, option: "bits" },
      note: KEYGEN_NOTE,
    })),
    { api: "utils.parseKey", operation: "key-import", function: "other", protocol: "SSH", note: PARSED_KEY },
    { api: "utils.parseKey().sign", operation: "sign", function: "signature", protocol: "SSH", note: `${PARSED_KEY}; without a hash argument it uses the key's own (sha1 for an ssh-rsa key, keyParser.js:686,909; sha256/384/512 for ECDSA by curve)` },
    { api: "utils.parseKey().verify", operation: "verify", function: "signature", protocol: "SSH", note: PARSED_KEY },
    ...["getPrivatePEM", "getPublicPEM", "getPublicSSH"].map((m): CryptoOp => ({ api: `utils.parseKey().${m}`, operation: "key-export", function: "other", protocol: "SSH", note: PARSED_KEY })),
    connect("Client().connect", 0, "client connection: the key exchange list is `algorithms.kex`; the client key (`privateKey`) and the server's host key decide the signatures"),
    connect("Server", 0, "server: the key exchange list is `algorithms.kex`; the `hostKeys` key material decides the host key algorithms"),
    connect("HTTPAgent", 0, "an HTTP agent tunnelled over an SSH client connection made with this configuration"),
    connect("HTTPSAgent", 0, "an HTTPS agent tunnelled over an SSH client connection made with this configuration"),
    ...["OpenSSHAgent", "PageantAgent", "CygwinAgent", "createAgent"].map((api): CryptoOp => ({ api, operation: "other", function: "signature", protocol: "SSH", note: "an SSH agent client: the agent holds the keys" })),
    ...["OpenSSHAgent().sign", "PageantAgent().sign", "CygwinAgent().sign", "createAgent().sign", "AgentProtocol().sign"].map(agentSign),
  ],
  inert: ["Client", "AgentProtocol", "utils.parseKey().equals", "utils.sftp.flagsToString", "utils.sftp.stringToFlags"],
};

/**
 * ssh2. `utils.generateKeyPair(type, { bits })` makes RSA, ECDSA or Ed25519 keys; `Client().connect(cfg)`,
 * `new Server(cfg)` and the HTTP agents take `algorithms.kex` (default: X25519, ECDH and finite-field DH, no
 * post-quantum method); keys read by `utils.parseKey` and held by SSH agents decide their own algorithms.
 */
export function ssh2() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default ssh2;
