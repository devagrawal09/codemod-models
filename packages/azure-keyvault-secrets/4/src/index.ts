import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@azure/keyvault-secrets",
    ecosystem: "npm",
    modules: [
      "@azure/keyvault-secrets"
    ],
    modeledFor: "4.x"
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
 * @azure/keyvault-secrets. A client for Azure Key Vault secrets: it stores and reads secret values.
 * It performs no signing, verification or key agreement in this repository's code.
 */
export function azureKeyvaultSecrets() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default azureKeyvaultSecrets;
