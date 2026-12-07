import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/** Password hashing (bcrypt/__init__.pyi): outside a public-key inventory. */
const symmetric = (api: string, note: string): CryptoOp => ({ api, operation: "other", scope: "symmetric", note });

const SECURITY: LibrarySecurity = {
  library: { name: "bcrypt", ecosystem: "pypi", modules: ["bcrypt"], modeledFor: "5.x" },
  none: "password hashing (bcrypt, and bcrypt_pbkdf as kdf): no key, signature or key-agreement operation",
  crypto: [
    symmetric("hashpw", "password hash"),
    symmetric("checkpw", "password hash check"),
    symmetric("kdf", "bcrypt_pbkdf key derivation"),
  ],
  inert: ["gensalt"],
};

/**
 * bcrypt 5 (PyPI). `hashpw`, `checkpw`, `gensalt` and `kdf` hash passwords and derive keys. Nothing
 * here is public-key cryptography: a crypto inventory lists the calls as out of scope.
 */
export function bcrypt() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default bcrypt;
