import type { Asset, CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/** Solana transaction signatures are Ed25519. `Keypair.generate` draws a 32-byte seed (`lib/index.native.js:6751-6754`). */
const ED: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" };

const SECURITY: LibrarySecurity = {
  library: {
    name: "@solana/web3.js",
    ecosystem: "npm",
    modules: ["@solana/web3.js"],
    modeledFor: "3.x",
  },
  crypto: [
    { api: "Keypair.generate", operation: "keygen", function: "signature", algorithm: [{ fixed: ED }], note: "32-byte seed from crypto.getRandomValues, then fromSeed (lib/index.native.js:6751-6754, 6769-6772). No other curve" },
    { api: "Keypair.fromSeed", operation: "key-import", function: "signature", algorithm: [{ fixed: ED }], key: 0, note: "32-byte Ed25519 seed (lib/index.native.js:6769-6772)" },
    { api: "Keypair.fromSecretKey", operation: "key-import", function: "signature", algorithm: [{ fixed: ED }], key: 0, note: "64-byte secret representation (32-byte seed + 32-byte public key) (lib/index.native.js:6760-6764)" },
    { api: "Keypair().signBytes", operation: "sign", function: "signature", algorithm: [{ fixed: ED }], payload: 0, note: "64-byte Ed25519 signature via @solana/kit signBytes (lib/index.native.js:6827-6828)" },
    { api: "Keypair().signMessages", operation: "sign", function: "signature", algorithm: [{ fixed: ED }], note: "Kit MessagePartialSigner (lib/index.native.js:6816)" },
    { api: "Keypair().signTransactions", operation: "sign", function: "signature", algorithm: [{ fixed: ED }], note: "Kit TransactionPartialSigner (lib/index.native.js:6823)" },
    { api: "Keypair().verifySignature", operation: "verify", function: "signature", algorithm: [{ fixed: ED }], note: "lib/index.native.js:6834-6835" },
    { api: "PublicKey().verifySignature", operation: "verify", function: "signature", algorithm: [{ fixed: ED }], note: "lib/index.native.js:189-195" },
    { api: "Transaction().sign", operation: "sign", function: "signature", algorithm: [{ fixed: ED }], note: "signs the compiled legacy transaction message (lib/index.native.js:1441-1469)" },
    { api: "Transaction().partialSign", operation: "sign", function: "signature", algorithm: [{ fixed: ED }], note: "signs using the provided subset of legacy transaction signers (lib/index.native.js:1465-1493)" },
    { api: "Transaction().verifySignatures", operation: "verify", function: "signature", algorithm: [{ fixed: ED }], note: "verifies present legacy transaction signatures; by default also requires every signature (lib/index.native.js:1518-1534)" },
    { api: "Transaction().serialize", operation: "other", function: "signature", note: "serialization verifies legacy Ed25519 signatures by default; verifySignatures: false skips verification (lib/index.native.js:1540-1553)" },
    { api: "VersionedTransaction().sign", operation: "sign", function: "signature", algorithm: [{ fixed: ED }], note: "signs the serialized versioned transaction message with the supplied signers (lib/index.native.js:1906-1917)" },
  ],
  inert: ["Connection", "PublicKey", "Transaction", "VersionedTransaction", "SystemProgram", "LAMPORTS_PER_SOL"],
};

/**
 * @solana/web3.js 3. Keypairs and signatures are Ed25519. `Keypair.generate()` makes a 32-byte seed. No other curve.
 */
export function solanaWeb3() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default solanaWeb3;
