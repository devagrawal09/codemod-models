import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "node-vault",
    ecosystem: "npm",
    modules: [
      "node-vault"
    ],
    modeledFor: "0.13.x"
  },
  none: "stores and reads secrets: no public-key operation of its own",
  inert: [
    "*",
    "*.*",
    "*.*.*",
    "*.*.*.*"
  ]
};

/**
 * node-vault. A client for HashiCorp Vault: it stores and reads secret values.
 * It performs no signing, verification or key agreement in this repository's code.
 */
export function nodeVault() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nodeVault;
