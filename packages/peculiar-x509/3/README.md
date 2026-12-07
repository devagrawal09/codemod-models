# @codemod-models/peculiar-x509-3

@peculiar/x509 3: X.509 certificates, CSRs and CRLs over WebCrypto; the signing key's algorithm decides (SHA-256 by default), ML-DSA and SLH-DSA included.

`peculiarX509().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `X509CertificateGenerator.create` / `createSelfSigned`, `Pkcs10CertificateRequestGenerator.create` and `X509CrlGenerator.create` sign: the signing key decides (`signingKey`, or `keys` for a key pair), followed to its generation in code; when it cannot be followed, a `signingAlgorithm.name` literal names the family. Parsing: `new X509Certificate`, `new X509Certificates`, `new X509Crl`, `new Pkcs10CertificateRequest`, `new PublicKey`, `PublicKey.create`. Verification: `verify` on a certificate, CRL or CSR, `isSelfSigned`, `X509ChainBuilder().build` / `buildToAnchor`. Import into WebCrypto: `PublicKey().export`, `X509Certificate().publicKey.export`.
- **Algorithm names**: this package's table holds the Web Crypto signature names (RSASSA-PKCS1-v1_5, RSA-PSS, ECDSA, Ed25519, Ed448), ML-DSA-44/65/87 (`MlDsaAlgorithm`, `build/index.js:1937`) and the twelve SLH-DSA parameter sets (`SlhDsaAlgorithm`, `build/index.js:1964-2019`).
- **Defaults**: a certificate's hash is SHA-256 when `signingAlgorithm` is absent (`build/index.js:2765-2773`); the key's own algorithm is spread over `signingAlgorithm`, so the key's name and curve win in every generator (`build/index.js:2161-2167`, `2765-2773`, `3051-3058`). `notAfter` defaults to one year (`build/index.js:2746`). `verify()` with no `publicKey` uses the certificate's own key (`build/index.js:2280-2290`). Thumbprints are SHA-1 by default.
- **Not public-key operations**: `getThumbprint`, `getKeyIdentifier`, `SubjectKeyIdentifierExtension.create`, `AuthorityKeyIdentifierExtension.create` (hashes). Inert: names, general names, extension and attribute classes, `PemConverter`, `cryptoProvider`, `X509ChainBuilder` and `X509CrlEntry` construction, `X509ChainBuildError`.
- **Limits**: a certificate, CRL or CSR made by a generator is not followed to its methods. Parsed data (certificates, CRLs, CSRs, SPKI) carries its own algorithm, so those records are not confirmable from code.
- Verified against @peculiar/x509 3.1.0 (`build/index.d.ts`, `build/index.js`, README.md); see `docs/security-models/verification/crypto-tier2.json`.

It knows only `@peculiar/x509`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
