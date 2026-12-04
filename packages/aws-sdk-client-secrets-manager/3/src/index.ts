import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const SECURITY: LibrarySecurity = {
  library: {
    name: "@aws-sdk/client-secrets-manager",
    ecosystem: "npm",
    modules: [
      "@aws-sdk/client-secrets-manager"
    ],
    modeledFor: "3.x"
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
 * @aws-sdk/client-secrets-manager. A client for AWS Secrets Manager: it stores and reads secret values.
 * It performs no signing, verification or key agreement in this repository's code.
 */
export function awsSdkClientSecretsManager() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default awsSdkClientSecretsManager;
