import * as ed from "@noble/ed25519";
import { signAsync as edSign, verifyAsync as edVerify } from "@noble/ed25519";

export async function use(message: any, secretKey: any, publicKey: any, signature: any, bytes: any) {
  ed.sign(message, secretKey);
  await ed.signAsync(message, secretKey);
  ed.verify(signature, message, publicKey);
  await ed.verifyAsync(signature, message, publicKey, { zip215: false });
  ed.keygen();
  await ed.keygenAsync();
  ed.utils.randomSecretKey();
  ed.getPublicKey(secretKey);
  await ed.getPublicKeyAsync(secretKey);
  ed.utils.getExtendedPublicKey(secretKey);
  await ed.utils.getExtendedPublicKeyAsync(secretKey);
  ed.Point.fromBytes(publicKey);
  ed.Point.fromHex(bytes);
  ed.hash(message);
  ed.hashes.sha512(message);
  await ed.hashes.sha512Async(message);
  ed.etc.randomBytes(32);
  ed.etc.bytesToHex(bytes);
  ed.etc.hexToBytes(bytes);
  ed.etc.concatBytes(bytes, bytes);
  ed.etc.mod(1n);
  ed.etc.invert(1n, 7n);
  await edSign(message, secretKey);
  await edVerify(signature, message, publicKey);
}
