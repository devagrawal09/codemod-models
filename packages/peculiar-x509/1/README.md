# @codemod-models/peculiar-x509-1

@peculiar/x509 1: X.509 certificates, CSRs and CRLs over WebCrypto; the signing key's algorithm decides (SHA-256 by default).

`peculiarX509().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `X509CertificateGenerator.create` / `createSelfSigned`, `Pkcs10CertificateRequestGenerator.create` and `X509CrlGenerator.create` sign: the signing key decides (`signingKey`, or `keys` for a key pair), followed to its generation in code; when it cannot be followed, a `signingAlgorithm.name` literal names the family (the shared `webcrypto` vocabulary). Parsing: `new X509Certificate`, `new X509Certificates`, `new X509Crl`, `new Pkcs10CertificateRequest`, `new PublicKey`, `PublicKey.create`. Verification: `verify` on a certificate, CRL or CSR, `isSelfSigned`, `X509ChainBuilder().build`. Import into WebCrypto: `PublicKey().export`, `X509Certificate().publicKey.export`.
- **Defaults**: a certificate's hash is SHA-256 when `signingAlgorithm` is absent (`build/x509.es.js:2947-2953`); the key's own algorithm is spread over `signingAlgorithm`, so the key's name and curve win in every generator (`build/x509.es.js:2424-2426`, `2947-2953`, `3324-3326`). `notAfter` defaults to one year (`build/x509.es.js:2922`). `verify()` with no `publicKey` uses the certificate's own key (`build/x509.es.js:2589-2598`). Thumbprints are SHA-1 by default.
- **No post-quantum algorithms**: 1.14.3 has no ML-DSA or SLH-DSA algorithm classes; they arrived in 3.x.
- **Not public-key operations**: `getThumbprint`, `getKeyIdentifier`, `SubjectKeyIdentifierExtension.create`, `AuthorityKeyIdentifierExtension.create` (hashes). Inert: names, general names, extension and attribute classes, `PemConverter`, `cryptoProvider`, `X509ChainBuilder` and `X509CrlEntry` construction.
- **Limits**: a certificate, CRL or CSR made by a generator is not followed to its methods. Parsed data (certificates, CRLs, CSRs, SPKI) carries its own algorithm, so those records are not confirmable from code.
- Verified against @peculiar/x509 1.14.3 (`build/index.d.ts`, `build/x509.es.js`, README.md); see `docs/security-models/verification/crypto-tier2.json`.

It knows only `@peculiar/x509`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
