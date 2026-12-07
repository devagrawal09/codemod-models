import * as openpgp from "openpgp";
import { generateKey as makeKey, encrypt } from "openpgp";

export async function use(a: any, b: any, c: any) {
  openpgp.generateKey({ type: "rsa", rsaBits: 4096, userIDs: [{ name: "a", email: "a@example.com" }], format: "armored" });
  openpgp.readKey({ armoredKey: a });
  openpgp.readKeys({ armoredKeys: a });
  openpgp.readPrivateKey({ armoredKey: a });
  openpgp.readPrivateKeys({ armoredKeys: a });
  openpgp.encrypt({ message: a, encryptionKeys: b, signingKeys: c });
  openpgp.decrypt({ message: a, decryptionKeys: b, verificationKeys: c });
  openpgp.sign({ message: a, signingKeys: b, detached: true });
  openpgp.verify({ message: a, signature: b, verificationKeys: c });
  openpgp.encryptSessionKey({ data: a, algorithm: "aes256", encryptionKeys: b });
  openpgp.decryptSessionKeys({ message: a, decryptionKeys: b });
  openpgp.reformatKey({ privateKey: a, userIDs: b });
  openpgp.revokeKey({ key: a });
  openpgp.generateSessionKey({ encryptionKeys: a });
  openpgp.encryptKey({ privateKey: a, passphrase: b });
  openpgp.decryptKey({ privateKey: a, passphrase: b });
  openpgp.readMessage({ armoredMessage: a });
  openpgp.createMessage({ text: a });
  openpgp.readCleartextMessage({ cleartextMessage: a });
  openpgp.createCleartextMessage({ text: a });
  openpgp.readSignature({ armoredSignature: a });
  openpgp.enums.read(openpgp.enums.publicKey, a);
  openpgp.enums.write(openpgp.enums.curve, a);
  makeKey({ type: "ecc", curve: "nistP256", userIDs: [{ name: "a" }] });
  makeKey({ userIDs: [{ name: "a" }] });
  makeKey({ type: "rsa", userIDs: [{ name: "a" }] });
  encrypt({ message: a, passwords: [b] });
}
