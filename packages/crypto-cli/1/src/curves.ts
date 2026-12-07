/** Curve names accepted by the command models. */
export const CMD_CURVE: Record<string, { parameters: string; key_bits: number }> = {
  prime256v1: { parameters: "P-256", key_bits: 256 },
  secp256r1: { parameters: "P-256", key_bits: 256 },
  "P-256": { parameters: "P-256", key_bits: 256 },
  p256: { parameters: "P-256", key_bits: 256 },
  secp384r1: { parameters: "P-384", key_bits: 384 },
  "P-384": { parameters: "P-384", key_bits: 384 },
  p384: { parameters: "P-384", key_bits: 384 },
  secp521r1: { parameters: "P-521", key_bits: 521 },
  "P-521": { parameters: "P-521", key_bits: 521 },
  p521: { parameters: "P-521", key_bits: 521 },
  secp256k1: { parameters: "secp256k1", key_bits: 256 },
  "P-256K": { parameters: "secp256k1", key_bits: 256 },
};
