import secp from "secp256k1";
import { ecdh as sharedSecret, ecdsaSign as signDigest } from "secp256k1";

export async function use(msg32: any, privKey: any, pubKey: any, sig: any, tweak: any, seed: any, der: any) {
  secp.ecdsaSign(msg32, privKey);
  secp.ecdsaVerify(sig, msg32, pubKey);
  secp.ecdsaRecover(sig, 0, msg32, false);
  secp.ecdh(pubKey, privKey);
  secp.publicKeyCreate(privKey, true);
  secp.privateKeyVerify(privKey);
  secp.publicKeyVerify(pubKey);
  secp.publicKeyConvert(pubKey, false);
  secp.privateKeyNegate(privKey);
  secp.privateKeyTweakAdd(privKey, tweak);
  secp.privateKeyTweakMul(privKey, tweak);
  secp.publicKeyNegate(pubKey);
  secp.publicKeyCombine([pubKey, pubKey]);
  secp.publicKeyTweakAdd(pubKey, tweak);
  secp.publicKeyTweakMul(pubKey, tweak);
  secp.signatureNormalize(sig);
  secp.signatureExport(sig);
  secp.signatureImport(der);
  secp.contextRandomize(seed);
  signDigest(msg32, privKey, { data: seed });
  sharedSecret(pubKey, privKey, {});
}
