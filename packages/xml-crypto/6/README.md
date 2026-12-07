# @codemod-models/xml-crypto-6

xml-crypto: XML digital signatures; `new SignedXml({ signatureAlgorithm })` fixes the signing algorithm, and verification is RSA unless `enableHMAC()`.

`xmlCrypto().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `new SignedXml(options)` (`signatureAlgorithm` read with the library's URI table), its `computeSignature` / `computeSignatureAsync` (the algorithm of the `SignedXml` that made the receiver) and `checkSignature` / `checkSignatureAsync` (RSA: the document's SignatureMethod picks among the registered RSA algorithms; the key size comes from the certificate).
- **Algorithm table** (`signatureAlgorithm`): `xmldsig#rsa-sha1`, `xmldsig-more#rsa-sha256`, `xmldsig-more#sha256-rsa-MGF1` (RSA-PSS), `xmldsig-more#rsa-sha512` are RSA; `xmldsig#hmac-sha1` is symmetric (only after `enableHMAC()`).
- **Default**: none in 6.x. `signatureAlgorithm` starts `undefined` (`lib/signed-xml.js:68`) and `computeSignature` throws `signatureAlgorithm is required` without it (`lib/signed-xml.js:467-470`). Older majors (2.x, 3.x) defaulted to rsa-sha1; they are not modeled here (6 is both the latest and the most-used major).
- A `signatureAlgorithm` set as a property after construction (`sig.signatureAlgorithm = ...`) is not read: such a call stays `needs_validation` with the note above.
- `types`: a receiver declared as `SignedXml` is `SignedXml()`.
- **Post-quantum safe**: nothing; every registered public-key algorithm is RSA.
- **Out of scope / inert**: `enableHMAC` (symmetric), references and digests (`addReference`), canonicalizers, `loadSignature`, `getSignedXml`, KeyInfo helpers and PEM utilities.
- Verified against xml-crypto 6.4.0 (`lib/index.d.ts`, `lib/signed-xml.d.ts`, `lib/signed-xml.js`, `lib/types.d.ts`, `lib/signature-algorithms.d.ts`); see `docs/security-models/verification/crypto-tier2.json`.

It knows only `xml-crypto`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` calls each API path in the table, plus an aliased named import: it checks that each API path is reached from code of the documented shape. It does not check that the table is complete.
