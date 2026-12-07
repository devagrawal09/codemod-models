# @codemod-models/sshpk-1

sshpk: SSH, PEM and X.509 keys and certificates; generatePrivateKey makes ECDSA (nistp256 by default) or Ed25519 keys, and a key's signers follow the key.

`sshpk().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: key generation (`generatePrivateKey`, `PrivateKey.generate`: the `curve` option, then the type); key import (`parseKey`, `parsePrivateKey`, `Key.parse`, `PrivateKey.parse`: the type is in the key data; `new Key` / `new PrivateKey`: the `type` option); on a key those calls return, `createSign`, `createVerify`, `createDiffieHellman` / `createDH`, `toBuffer` / `toString` (export) and `derive` (Ed25519 to X25519 and back), each following the call that made the key; certificates (`createCertificate` and `createSelfSignedCertificate` sign with the issuer key, `parseCertificate` reads one, `isSignedBy` / `isSignedByKey` verify, `signWith` signs); `parseSignature` reads a signature's encoding for a named key type.
- **Defaults**: an `'ecdsa'` key with no `curve` is nistp256 (P-256) (`private-key.js:212-216`); only `'ecdsa'` and `'ed25519'` keys are generated. A signer or verifier with no hash argument uses the key's default hash (`key.js:145-162`: RSA sha256, DSA sha1, or sha256 above 1024 bits, ECDSA by curve, Ed25519 sha512). Certificates are signed `<key type>-<default hash>` for X.509 (`formats/x509.js:459-464`) and with sha1 for RSA and DSA in OpenSSH certificates (`formats/openssh-cert.js:189-202`).
- **Not cryptography**: fingerprints (`parseFingerprint` and `Fingerprint.*`, a hash of a key), identities (`identityFor*`, `Identity.*`), the error classes, and the `is*` checks.
- **Limits**: methods are listed on keys and certificates made by the calls above, or declared as `Key`, `PrivateKey` or `Certificate`. A key reached through `toPublic()` or `derive()` is not followed to its methods. `computeSecret` on a Diffie-Hellman object is not listed; `createDH` is the key-agreement call.
- Verified against sshpk 1.18.0 (`lib/index.js`, `lib/key.js`, `lib/private-key.js`, `lib/certificate.js`, `lib/dhe.js`, `lib/algs.js`, `lib/formats/x509.js`, `lib/formats/openssh-cert.js`, README.md) and @types/sshpk 1.17.5; see `docs/security-models/verification/crypto-tier2.json`.

It knows only `sshpk`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
