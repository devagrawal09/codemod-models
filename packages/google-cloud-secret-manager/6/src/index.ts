import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@google-cloud/secret-manager",
    ecosystem: "npm",
    modules: [
      "@google-cloud/secret-manager"
    ],
    modeledFor: "6.x"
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
 * @google-cloud/secret-manager 6. A client for Google Cloud Secret Manager: it stores and reads secret values.
 * It performs no signing, verification or key agreement in this repository's code.
 */
export function googleCloudSecretManager() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default googleCloudSecretManager;
