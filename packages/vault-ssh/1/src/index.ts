import type { Asset } from "@codemod-models/security-facts-1";

const rsa: Asset = { family: "RSA", algorithm: "RSA", key_bits: null };
const ec: Asset = { family: "ECDSA", algorithm: "ECDSA", key_bits: null };
const ed: Asset = { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256 };
const curve = (bits: number): Asset => ({ family: "ECDSA", algorithm: `ECDSA P-${bits}`, parameters: `P-${bits}`, key_bits: bits });
const keyTypes = new Map<string, Asset>([
  ["rsa", rsa], ["ssh-rsa", rsa], ["ec", ec], ["ed25519", ed], ["ssh-ed25519", ed],
  ...[256, 384, 521].map((bits): [string, Asset] => [`ecdsa-sha2-nistp${bits}`, curve(bits)]),
]);

const REST = "POST /v1/<mount>/config/ca";
const SDK = "Client().secrets.ssh.submit_ca_information";
const fields = { operation: "keygen", function: "signature", protocol: "SSH" } as const;

export const vaultSshCa = {
  rest: REST as typeof REST,
  sdk: SDK as typeof SDK,
  ...fields,
  /** The caller has parsed the URL, replacing a single mount interpolation with a placeholder. */
  isRestPath(path: string): boolean {
    return /^\/v1\/(?:[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*|<mount>)\/config\/ca$/.test(path) &&
      !path.split("/").some((segment) => segment === "." || segment === "..");
  },
  /** hvac 2.x serializes its True default explicitly; raw HTTP requires an observed true flag. */
  matches(input: { api: typeof REST | typeof SDK; generate: boolean | undefined; suppliedKeyPair: boolean; managedKey: boolean }): boolean {
    return !input.suppliedKeyPair && !input.managedKey &&
      (input.generate === true || (input.api === SDK && input.generate === undefined));
  },
  keyType(keyType: string): Asset | undefined {
    return keyTypes.get(keyType);
  },
};
