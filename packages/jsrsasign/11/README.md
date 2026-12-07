# @codemod-models/jsrsasign-11

jsrsasign: RSA, ECDSA and DSA signatures, JWS and X.509 in JavaScript; the `alg`/`sigalg` name or the key fixes the algorithm.

`jsrsasign().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `KEYUTIL.generateKeypair` (`"RSA"` with a bit length, `"EC"` with a curve name), `KEYUTIL.getKey`, `getPEM`, `getJWK`, `getJWKFromKey`; `new KJUR.crypto.Signature({ alg })` (`<hash>with<RSA|RSAandMGF1|ECDSA|DSA>`, read with the library's table) and its `sign`, `signString`, `signHex`, `verify`; `KJUR.crypto.ECDSA({ curve })` (also the `ECDSA` export) and its `generateKeyPairHex`, `signHex`, `verifyHex`, `signWithMessageHash`, `verifyWithMessageHash`; `KJUR.jws.JWS.sign` (the `alg` argument, else the header's), `JWS.verify` (`acceptAlgs`, else the key), `JWS.verifyJWT` (`acceptField.alg`); `KJUR.asn1.x509.Certificate` and `X509Util.newCertPEM` (`sigalg`, `cakey`), `KJUR.asn1.csr.CertificationRequest` and `CSRUtil.newCSRPEM` (`sigalg`, `sbjprvkey`), `KJUR.asn1.cms.SignedData`; `RSAKey` (`generate`, `readPrivateKeyFromPEMString`, `sign`, `signPSS`, `verify`, `verifyPSS`); `X509` (`readCertPEM`, `readCertHex`, `getPublicKey`, `verifySignature`, `X509.getPublicKeyFromCertPEM`/`Hex`).
- Every `KJUR.crypto.*`, `KJUR.jws.*` and `KJUR.asn1.*` fact is listed twice, also as `crypto.*`, `jws.*`, `asn1.*`: the package exports those namespaces directly (`lib/jsrsasign.js:340-343`).
- **Defaults recorded** (in the notes): `KJUR.crypto.ECDSA` without `curve` is secp256r1 (`lib/jsrsasign.js:237`), and so is `KEYUTIL.generateKeypair("EC")` without a curve (it builds that object, `lib/jsrsasign.js:240`); `generateKeypair("RSA")` has no default size (`RSAGenerate`, `lib/jsrsasign.js:217`); `JWS.sign` with an empty `alg` takes the header's `alg`; `JWS.verify` without `acceptAlgs` accepts whatever the token header says (`lib/jsrsasign.js:245`).
- **Corrections to @types/jsrsasign 10.5**: `KJUR.crypto.Cipher.encrypt` / `decrypt` no longer do RSA in 11.x, only DES-EDE3-CBC and AES-CBC (`lib/jsrsasign.js:236`), so they are symmetric here; `RSAKey` has no `encrypt`/`decrypt` in 11.x.
- **Post-quantum safe**: nothing; jsrsasign has RSA, ECDSA (secp256r1/k1, secp384r1, secp521r1) and DSA only.
- **Out of scope**: `KJUR.crypto.MessageDigest`, `Mac`, `Util.*` hashes and random, `Cipher.*`, `JWS.parse`; encoders (`hextob64`, `pemtohex`, ...) and `Signature().init`/`update*` are inert. CRL, OCSP, TSP and CAdES builders are not in the table.
- `types`: receivers declared as `RSAKey` or `X509` are read as those objects.
- Verified against jsrsasign 11.1.5 (`lib/jsrsasign.js`) and @types/jsrsasign 10.5.15; see `docs/security-models/verification/crypto-tier2.json`.

It knows only `jsrsasign`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` calls each API path in the table, plus aliased named imports: it checks that each API path is reached from code of the documented shape. It does not check that the table is complete.
