import type { AlgorithmRule, Asset, CryptoOp, LibrarySecurity, SensitiveAction, Sink } from "@codemod-models/security-facts-1";

const both = (name: string) => [name, `${name}Sync`];
const modules = (name: string) => [`node:${name}`, name];

const SHELL = [...both("exec")];
const ARGV = [...both("execFile"), ...both("spawn"), "fork"];

const CHILD_PROCESS: LibrarySecurity = {
  library: { name: "node:child_process", ecosystem: "platform", modules: modules("child_process"), modeledFor: "24.x" },
  sinks: [
    ...SHELL.map((api): Sink => ({ api, kind: "command", variant: "shell", args: [0], note: "the string runs in a shell" })),
    ...ARGV.map((api): Sink => ({ api, kind: "command", variant: "argv", args: [0], note: "the first argument is the program; the array holds its arguments" })),
    ...ARGV.filter((api) => api !== "fork").flatMap((api): Sink[] => [
      { api, kind: "command", variant: "shell", args: [0, 1], when: { arg: { arg: 2, option: "shell" }, equals: true }, note: "`shell: true` joins the program and its arguments into a shell string" },
      { api, kind: "command", variant: "shell", args: [0], when: { arg: { arg: 1, option: "shell" }, equals: true }, note: "`shell: true` runs the string in a shell" },
    ]),
  ],
  actions: [...SHELL, ...ARGV].map((api): SensitiveAction => ({ api, kind: "exec" })),
};

const READ = ["readFile", "readdir", "stat", "lstat", "statfs", "open", "access", "exists", "opendir", "readlink", "realpath", "createReadStream", "watch", "watchFile", "openAsBlob"];
const WRITE = ["writeFile", "appendFile", "mkdir", "truncate", "chmod", "chown", "lchown", "utimes", "lutimes", "createWriteStream", "mkdtemp"];
const WRITE_TWO = ["rename", "copyFile", "cp", "symlink", "link"];
const DELETE = ["unlink", "rm", "rmdir"];
const NO_SYNC = new Set(["createReadStream", "createWriteStream", "watch", "watchFile", "openAsBlob"]);
const NO_PROMISE = new Set(["exists"]);

const forms = (name: string): string[] => (NO_SYNC.has(name) ? [name] : NO_PROMISE.has(name) ? [name, `${name}Sync`] : [name, `${name}Sync`, `promises.${name}`]);
const fsSink = (name: string, args: number[]): Sink[] => forms(name).map((api) => ({ api, kind: "path", args }));
const fsAction = (name: string, kind: SensitiveAction["kind"]): SensitiveAction[] => forms(name).map((api) => ({ api, kind }));

const FS: LibrarySecurity = {
  library: { name: "node:fs", ecosystem: "platform", modules: [...modules("fs"), ...modules("fs/promises")], modeledFor: "24.x" },
  sinks: [
    ...[...READ, ...WRITE, ...DELETE].flatMap((name) => fsSink(name, [0])),
    ...WRITE_TWO.flatMap((name) => fsSink(name, [0, 1])),
    ...forms("glob").map((api): Sink => ({ api, kind: "path", args: [0, { arg: 1, option: "cwd" }], note: "the pattern, and the directory it is matched under" })),
  ],
  actions: [...[...WRITE, ...WRITE_TWO].flatMap((name) => fsAction(name, "fs-write")), ...DELETE.flatMap((name) => fsAction(name, "fs-delete"))],
};

const PATH: LibrarySecurity = {
  library: { name: "node:path", ecosystem: "platform", modules: modules("path"), modeledFor: "24.x" },
  propagators: [
    ...["join", "resolve", "normalize", "relative", "format", "dirname", "toNamespacedPath"].flatMap((name) => [name, `posix.${name}`, `win32.${name}`]),
    ...["basename", "extname"].flatMap((name) => [name, `posix.${name}`, `win32.${name}`]),
  ].map((api) => ({ api })),
  inert: ["isAbsolute", "parse", "sep", "delimiter", "matchesGlob"],
};

const REQUEST_ARGS = [0, ...[0, 1].flatMap((arg) => [{ arg, option: "host" }, { arg, option: "hostname" }])];
const URL_SINK = "the URL, or the host of the options; with both, the options win";
/** Node 24 `SecureContextOptions` (`key` / `cert` / `pfx`). @types/node 24: the algorithm is in the material, not a literal. */
const SERVER_KEY = "server TLS key material (`key`, `cert` or `pfx` of the options): the algorithm comes from that material, which is not read";
const tlsMaterial = (api: string, where: string): CryptoOp => ({
  api,
  operation: "tls-config",
  function: "key_exchange",
  protocol: "TLS",
  algorithm: [{ fromKey: true }],
  key: { arg: 0, option: "key" },
  note: `${SERVER_KEY}. ${where}`,
});

const HTTP: LibrarySecurity = {
  library: { name: "node:http", ecosystem: "platform", modules: modules("http"), modeledFor: "24.x" },
  sinks: ["request", "get"].map((api): Sink => ({ api, kind: "url", args: REQUEST_ARGS, note: URL_SINK })),
  actions: ["request", "get"].map((api): SensitiveAction => ({ api, kind: "outbound-request" })),
  inert: ["createServer", "Agent", "STATUS_CODES", "METHODS"],
};

const HTTPS: LibrarySecurity = {
  library: { name: "node:https", ecosystem: "platform", modules: modules("https"), modeledFor: "24.x" },
  sinks: ["request", "get"].map((api): Sink => ({ api, kind: "url", args: REQUEST_ARGS, note: URL_SINK })),
  actions: ["request", "get"].map((api): SensitiveAction => ({ api, kind: "outbound-request" })),
  switches: [
    ...["request", "get"].flatMap((api) => [0, 1].map((arg) => ({ api, arg: { arg, option: "rejectUnauthorized" }, concern: "tls-verify" as const, unsafe: [false] }))),
    { api: "Agent", arg: { arg: 0, option: "rejectUnauthorized" }, concern: "tls-verify", unsafe: [false], note: "`https.Agent`; `http.Agent` has no TLS options" },
  ],
  crypto: [tlsMaterial("createServer", "`https.createServer([options][, requestListener])`; options extend `tls.TlsOptions` (Node 24 https docs)")],
  inert: ["request", "get", "Agent", "STATUS_CODES", "METHODS"],
};

const HTTP2: LibrarySecurity = {
  library: { name: "node:http2", ecosystem: "platform", modules: modules("http2"), modeledFor: "24.x" },
  sinks: [{ api: "connect", kind: "url", args: [0], note: "`http2.connect(authority)`: the server the session connects to" }],
  actions: [{ api: "connect", kind: "outbound-request" }],
  switches: [{ api: "connect", arg: { arg: 1, option: "rejectUnauthorized" }, concern: "tls-verify", unsafe: [false], note: "`http2.connect(authority, options)`" }],
  crypto: [tlsMaterial("createSecureServer", "`http2.createSecureServer(options[, onRequestHandler])`; `SecureServerOptions` extends `tls.TlsOptions`. `http2.createServer` is cleartext")],
  inert: ["connect", "createServer"],
};

const UTIL: LibrarySecurity = {
  library: { name: "node:util", ecosystem: "platform", modules: [...modules("util"), ...modules("url"), ...modules("querystring"), ...modules("buffer")], globals: ["Buffer"], modeledFor: "24.x" },
  propagators: ["format", "inspect", "URL", "URL().toString", "URL().href", "fileURLToPath", "pathToFileURL", "parse", "stringify", "unescape", "Buffer.from", "Buffer.concat", "Buffer.from().toString"].map((api) => ({ api })),
  sanitizers: [{ api: "escape", for: ["url"], note: "`querystring.escape` percent-encodes `/`, `?`, `#`, `@` and `:`, so the value cannot change the host or add a query; a bare `..` comes back as it is and climbs one path segment" }],
};

/** The Web Crypto `SubtleCrypto` methods under a prefix (`crypto.subtle` as a global, `subtle` and `webcrypto.subtle` of `node:crypto`). */
function subtleCrypto(prefix: string): CryptoOp[] {
  const name = (arg: number): AlgorithmRule[] => [{ from: { arg, option: "name" }, names: "webcrypto" }, { from: arg, names: "webcrypto" }];
  const absent = "the algorithm name is not a literal in reach: the key or a value from outside decides";
  return [
    { api: `${prefix}.generateKey`, operation: "keygen", function: "other", algorithm: name(0), curve: { arg: 0, option: "namedCurve" }, keySize: { arg: 0, option: "modulusLength" }, note: absent },
    { api: `${prefix}.importKey`, operation: "key-import", function: "other", algorithm: name(2), curve: { arg: 2, option: "namedCurve" }, note: absent },
    { api: `${prefix}.exportKey`, operation: "key-export", function: "other", algorithm: [{ fromKey: true }], key: 1, note: "key export: the key decides the algorithm" },
    { api: `${prefix}.sign`, operation: "sign", function: "signature", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.verify`, operation: "verify", function: "signature", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.encrypt`, operation: "encrypt", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.decrypt`, operation: "decrypt", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.deriveKey`, operation: "key-agreement", function: "key_exchange", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.deriveBits`, operation: "key-agreement", function: "key_exchange", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent },
    { api: `${prefix}.wrapKey`, operation: "encrypt", algorithm: [...name(3), { fromKey: true }], key: 2, note: absent },
    { api: `${prefix}.unwrapKey`, operation: "decrypt", algorithm: name(3), key: 2, note: absent },
    { api: `${prefix}.getPublicKey`, operation: "key-export", function: "other", algorithm: [{ fromKey: true }], key: 0, note: "the private key passed in decides the algorithm" },
    ...["encapsulateBits", "encapsulateKey", "decapsulateBits", "decapsulateKey"].map((m): CryptoOp => ({ api: `${prefix}.${m}`, operation: "kem", function: "key_exchange", algorithm: [...name(0), { fromKey: true }], key: 1, note: absent })),
    { api: `${prefix}.digest`, operation: "other", scope: "symmetric", note: "hash API: outside a public-key inventory" },
  ];
}

const symmetric = (api: string): CryptoOp => ({ api, operation: "other", scope: "symmetric" });
const RSA_ENCRYPTION: Asset = { family: "RSA", algorithm: "RSA (padding from options)", key_bits: null, function: "public_key_encryption" };
const DH: Asset = { family: "DH", algorithm: "Diffie-Hellman", key_bits: null, function: "key_exchange" };
const KEY_DECIDES = "the digest is given; the family (RSA, ECDSA or DSA) and the size come from the runtime key";

const KEY_EXPORT = "key export: the algorithm comes from the key, which is not read";

const CRYPTO: LibrarySecurity = {
  library: { name: "node:crypto", ecosystem: "platform", modules: modules("crypto"), modeledFor: "24.x" },
  types: {
    "KeyObject()": ["KeyObject"], "X509Certificate()": ["X509Certificate"],
    "createSign()": ["Sign"], "createVerify()": ["Verify"],
  },
  keyTypeGuards: [{ property: "asymmetricKeyType", names: "node-key-type" }],
  crypto: [
    { api: "sign", operation: "sign", function: "signature", algorithm: [{ fromKey: true }], key: 2, payload: 1, note: "no key generated in code and no asymmetricKeyType guard on the key binding: the runtime key decides (Ed25519/Ed448 with a null algorithm, else RSA or ECDSA with the digest given)" },
    { api: "verify", operation: "verify", verification: "false", function: "signature", algorithm: [{ fromKey: true }], key: 2, payload: 1, note: "no key generated in code and no asymmetricKeyType guard on the key binding: the runtime key decides (Ed25519/Ed448 with a null algorithm, else RSA or ECDSA with the digest given)" },
    { api: "createSign", operation: "sign", function: "signature", note: KEY_DECIDES },
    { api: "createVerify", operation: "verify", function: "signature", note: KEY_DECIDES },
    { api: "createSign().sign", operation: "sign", function: "signature", algorithm: [{ fromKey: true }], key: 0, note: KEY_DECIDES },
    { api: "createVerify().verify", operation: "verify", function: "signature", algorithm: [{ fromKey: true }], key: 0, note: KEY_DECIDES },
    { api: "createECDH", operation: "key-agreement", function: "key_exchange", algorithm: [{ from: 0, names: "curve" }], note: "the curve is not a literal in reach" },
    { api: "createECDH().computeSecret", operation: "key-agreement", function: "key_exchange", algorithm: [{ fromMaker: true }] },
    { api: "createECDH().generateKeys", operation: "keygen", function: "key_exchange", algorithm: [{ fromMaker: true }] },
    ...["generateKeyPair", "generateKeyPairSync"].map((api): CryptoOp => ({ api, operation: "keygen", function: "other", ...(api === "generateKeyPairSync" ? { keyResult: { asymmetric: true, members: ["publicKey", "privateKey"] } } : {}), algorithm: [{ from: 0, names: "node-key-type" }], keySize: { arg: 1, option: "modulusLength" }, curve: { arg: 1, option: "namedCurve" }, note: "the key type is not a literal in reach" })),
    ...["createPublicKey", "createPrivateKey"].map((api): CryptoOp => ({ api, operation: "key-import", scope: "public-key", function: "other", algorithm: [{ fromKey: true }], note: "key import: the algorithm and size come from the key material, which is not read" })),
    ...["createSecretKey", "generateKey", "generateKeySync"].map((api): CryptoOp => ({ api, operation: api === "createSecretKey" ? "key-import" : "keygen", scope: "symmetric" })),
    ...["publicEncrypt", "privateEncrypt"].map((api): CryptoOp => ({ api, operation: "encrypt", algorithm: [{ fixed: RSA_ENCRYPTION }] })),
    ...["privateDecrypt", "publicDecrypt"].map((api): CryptoOp => ({ api, operation: "decrypt", algorithm: [{ fixed: RSA_ENCRYPTION }] })),
    { api: "createDiffieHellman", operation: "key-agreement", algorithm: [{ fixed: DH }], keySize: 0, note: "the first argument is the prime length when it is a number, else the prime itself" },
    ...["createDiffieHellmanGroup", "getDiffieHellman"].map((api): CryptoOp => ({ api, operation: "key-agreement", algorithm: [{ fixed: DH }], note: "the argument is a group name (`modp14` is 2048 bits), not a size" })),
    { api: "diffieHellman", operation: "key-agreement", function: "key_exchange", note: "the key pair decides (DH, ECDH, X25519 or X448)" },
    { api: "X509Certificate", operation: "cert-parse", function: "other", protocol: "X.509", note: "the certificate's key and signature algorithm are data, not code" },
    { api: "X509Certificate().publicKey", access: "property", operation: "key-export", function: "other", algorithm: [{ fromKey: true }], note: "property `X509Certificate#publicKey` (a `KeyObject`, not a call; @types/node 24). The certificate's key decides" },
    { api: "X509Certificate().publicKey.export", operation: "key-export", function: "other", algorithm: [{ fromMaker: true }], note: KEY_EXPORT },
    { api: "X509Certificate().verify", operation: "cert-verify", function: "signature", protocol: "X.509", algorithm: [{ fromKey: true }], key: 0, note: "verifies this certificate's signature with the public key argument; no chain, validity or name check (`x509.verify`, Node 24)" },
    { api: "X509Certificate().checkPrivateKey", operation: "cert-verify", function: "signature", protocol: "X.509", algorithm: [{ fromKey: true }], key: 0, note: "whether this certificate's public key matches the private key argument (`x509.checkPrivateKey`, Node 24)" },
    { api: "KeyObject.from", operation: "key-import", function: "other", keyResult: { from: 0 }, note: "key object: the algorithm comes from the key material" },
    { api: "KeyObject.from().export", operation: "key-export", function: "other", algorithm: [{ fromMaker: true }], note: KEY_EXPORT },
    { api: "createPublicKey().export", operation: "key-export", function: "other", algorithm: [{ fromMaker: true }], note: KEY_EXPORT },
    { api: "createPrivateKey().export", operation: "key-export", function: "other", algorithm: [{ fromMaker: true }], note: KEY_EXPORT },
    { api: "KeyObject().export", operation: "key-export", function: "other", algorithm: [{ fromKey: true }], note: "`KeyObject#export` (Node 24 `keyObject.export`). A local `export()` is not this: the receiver's declared type must be `KeyObject`" },
    ...["encapsulate", "decapsulate"].map((api): CryptoOp => ({ api, operation: "kem", function: "key_exchange", algorithm: [{ fromKey: true }], key: 0, note: "the key's type decides the key encapsulation mechanism" })),
    ...subtleCrypto("subtle"),
    ...subtleCrypto("webcrypto.subtle"),
    ...["createHash", "createHmac", "createCipheriv", "createDecipheriv", "hkdf", "hkdfSync", "pbkdf2", "pbkdf2Sync", "scrypt", "scryptSync", "argon2", "argon2Sync", "randomBytes", "randomUUID", "randomInt", "randomFill", "randomFillSync", "getRandomValues", "webcrypto.getRandomValues", "timingSafeEqual", "getHashes", "getCiphers", "getCurves", "hash", "createHash().update", "createHash().digest", "createHmac().update", "createHmac().digest"].map(symmetric),
  ],
  inert: ["createSign().update", "createVerify().update", "constants"],
};

const CERT_READ = "the certificate's key and signature algorithm are data, not code";

const TLS: LibrarySecurity = {
  library: { name: "node:tls", ecosystem: "platform", modules: modules("tls"), modeledFor: "24.x" },
  types: { "TLSSocket()": ["TLSSocket"] },
  crypto: [
    tlsMaterial("createServer", "`tls.createServer([options][, secureConnectionListener])` (Node 24 tls docs)"),
    tlsMaterial("createSecureContext", "`tls.createSecureContext([options])` (Node 24 tls docs)"),
    ...(["getCertificate", "getPeerCertificate"] as const).map((method): CryptoOp => ({
      api: `TLSSocket().${method}`,
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: `${CERT_READ}. Returns the legacy certificate object (\`TLSSocket#${method}\`, @types/node 24). A user \`${method}()\` is not this: the receiver's declared type must be \`TLSSocket\``,
    })),
    ...(["getPeerX509Certificate", "getX509Certificate"] as const).map((method): CryptoOp => ({
      api: `TLSSocket().${method}`,
      operation: "cert-parse",
      function: "other",
      protocol: "X.509",
      note: `${CERT_READ}. Returns an \`X509Certificate\` (\`TLSSocket#${method}\`, Node 24). A user \`${method}()\` is not this: the receiver's declared type must be \`TLSSocket\``,
    })),
  ],
  inert: ["connect"],
  switches: [
    ...["connect", "createServer", "createSecureContext"].flatMap((api) => [
      ...(api === "createSecureContext" ? [] : [{ api, arg: { arg: 0, option: "rejectUnauthorized" }, concern: "tls-verify" as const, unsafe: [false] }]),
      { api, arg: { arg: 0, option: "minVersion" }, concern: "tls-version" as const, unsafe: ["TLSv1", "TLSv1.1"] },
      { api, arg: { arg: 0, option: "ciphers" }, concern: "tls-version" as const, unsafe: "absent" as const },
      { api, arg: { arg: 0, option: "ecdhCurve" }, concern: "tls-version" as const, unsafe: "absent" as const },
      { api, arg: { arg: 0, option: "sigalgs" }, concern: "tls-version" as const, unsafe: "absent" as const },
    ]),
    ...[1, 2].flatMap((arg) => [
      { api: "connect", arg: { arg, option: "rejectUnauthorized" }, concern: "tls-verify" as const, unsafe: [false], note: "`tls.connect(port, options)` or `tls.connect(port, host, options)`" },
      { api: "connect", arg: { arg, option: "minVersion" }, concern: "tls-version" as const, unsafe: ["TLSv1", "TLSv1.1"], note: "`tls.connect(port, options)` or `tls.connect(port, host, options)`" },
    ]),
  ],
};

/**
 * Node.js 24 built-ins as the security models see them. Each piece covers one module group:
 *
 * ```ts
 * const libraries = [...node().security()];           // every group
 * const onlyProcesses = node().childProcess();        // node:child_process
 * ```
 */
export function node() {
  return {
    /** `node:child_process`: shell strings, argv programs, `shell: true`. */
    childProcess: (): LibrarySecurity => CHILD_PROCESS,
    /** `node:fs` and `node:fs/promises`: every call that takes a path, and which of them write or delete. */
    fs: (): LibrarySecurity => FS,
    /** `node:path`: the helpers carry their input; none is a sanitizer (`basename("a/..")` is `..`). */
    path: (): LibrarySecurity => PATH,
    /** `node:http`: outbound requests. `createServer` here is cleartext, not a key. */
    http: (): LibrarySecurity => HTTP,
    /** `node:https`: outbound requests, the TLS verification switch, and `createServer` key material. */
    https: (): LibrarySecurity => HTTPS,
    /** `node:http2`: `connect`, and `createSecureServer` key material. `createServer` is cleartext. */
    http2: (): LibrarySecurity => HTTP2,
    /** `node:util`, `node:url`, `node:querystring`, `Buffer`: helpers that carry their input. */
    util: (): LibrarySecurity => UTIL,
    /** `node:crypto`: which calls are public-key operations and what fixes the algorithm of each. */
    crypto: (): LibrarySecurity => CRYPTO,
    /** `node:tls`: connection options, server key material, and certificate reads on a `TLSSocket`. */
    tls: (): LibrarySecurity => TLS,
    /** Every group. */
    security: (): LibrarySecurity[] => [CHILD_PROCESS, FS, PATH, HTTP, HTTPS, HTTP2, UTIL, CRYPTO, TLS],
  };
}

export default node;

export { legacyUrlFacts } from "./legacy-url.ts";
export type { LegacyUrlBinding, LegacyUrlCall, LegacyUrlConsumer, LegacyUrlFacts, LegacyUrlRead, LegacyUrlUse } from "./legacy-url.ts";
