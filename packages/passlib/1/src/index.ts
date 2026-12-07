import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

/** Password hashing. Outside a public-key inventory. */
const symmetric = (api: string, note: string): CryptoOp => ({ api, operation: "other", scope: "symmetric", note });

const SECURITY: LibrarySecurity = {
  library: { name: "passlib", ecosystem: "pypi", modules: ["passlib"], modeledFor: "1.x" },
  types: { "context.CryptContext()": ["CryptContext"] },
  none: "password hashing (CryptContext, the hash handlers, totp): no key, signature or key-agreement operation",
  crypto: [
    symmetric("context.CryptContext().hash", "password hash"),
    symmetric("context.CryptContext().verify", "password hash check"),
    symmetric("context.CryptContext().encrypt", "deprecated alias of hash"),
    symmetric("context.CryptContext().verify_and_update", "password hash check"),
    symmetric("totp.TOTP().verify", "one-time password check"),
  ],
  inert: ["context", "hash", "handlers", "totp", "crypto", "utils", "registry", "exc"],
};

/**
 * passlib 1. `CryptContext.hash` / `verify` and the hash handlers hash passwords. Nothing here is
 * public-key cryptography. The model exists so an import is known, not "not modeled".
 */
export function passlib() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default passlib;
