import type { CryptoOp, LibrarySecurity } from "@codemod-models/security-facts-1";

const sign = (api: string): CryptoOp => ({
  api,
  operation: "sign",
  function: "signature",
  protocol: "TUF",
  algorithm: [{ fromKey: true }],
  key: { arg: 0, option: "signer" },
  note: "the securesystemslib Signer decides the algorithm. This package does not generate keys (metadata.py:349)",
});

const SECURITY: LibrarySecurity = {
  library: { name: "tuf", ecosystem: "pypi", modules: ["tuf"], modeledFor: "7.x" },
  types: { "api.metadata.Metadata()": ["Metadata"] },
  crypto: [sign("api.metadata.Metadata().sign")],
  inert: ["ngclient", "api", "repository"],
};

/**
 * tuf 7 (`import tuf`). `Metadata.sign` uses a securesystemslib `Signer`. The algorithm is the
 * signer's. This package does not generate keys and has no default algorithm of its own.
 */
export function tuf() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default tuf;
