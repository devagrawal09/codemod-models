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
  crypto: [
    {
      api: "default().transitCreateKey",
      operation: "keygen",
      protocol: "KMS (HashiCorp Vault transit)",
      algorithm: [],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use",
      note: "the Vault key type is in the request body; Vault's type names are not in the vendored package"
    },
    {
      api: "default().encryptData",
      operation: "encrypt",
      protocol: "KMS (HashiCorp Vault transit)",
      algorithm: [],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().decryptData",
      operation: "decrypt",
      protocol: "KMS (HashiCorp Vault transit)",
      algorithm: [],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    },
    {
      api: "default().rewrapData",
      operation: "encrypt",
      protocol: "KMS (HashiCorp Vault transit)",
      algorithm: [],
      managed: "the key is held by the key-management service: its size, rotation and access policy are KMS metadata, not code; the code fixes only the algorithm it asks the KMS to use"
    }
  ],
  switches: [
    {
      api: "default",
      arg: {
        arg: 0,
        option: [
          "rpDefaults",
          "strictSSL"
        ]
      },
      concern: "tls-verify",
      unsafe: [
        false
      ],
      note: "`config.rpDefaults` is copied over the request defaults; `strictSSL: false` builds the https agent with `rejectUnauthorized: false`"
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: [
          "requestOptions",
          "strictSSL"
        ]
      },
      concern: "tls-verify",
      unsafe: [
        false
      ],
      note: "node-vault sets the https agent's `rejectUnauthorized` to `strictSSL !== false`"
    },
    {
      api: "default",
      arg: {
        arg: 0,
        option: [
          "requestOptions",
          "agentOptions",
          "rejectUnauthorized"
        ]
      },
      concern: "tls-verify",
      unsafe: [
        false
      ]
    }
  ],
  inert: [
    "default",
    "default().*"
  ]
};

/**
 * node-vault. A client for HashiCorp Vault: `vault.read` and `vault.write` store and read secret values.
 * `transitCreateKey`, `encryptData`, `decryptData` and `rewrapData` use Vault's transit engine: the key stays in Vault,
 * and its type (set on the key in Vault) decides the algorithm.
 */
export function nodeVault() {
  return {
    /** The library's security facts. */
    security: (): LibrarySecurity[] => [SECURITY],
  };
}

export default nodeVault;
