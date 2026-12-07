# @codemod-models/simplewebauthn-server-14

@simplewebauthn/server 14: passkey algorithms are COSE ids (EdDSA, ES256 and RS256 by default, ML-DSA-44 first when the runtime supports it); verification follows the credential's COSE key.

`simplewebauthnServer().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`), in two groups: the package root and `@simplewebauthn/server/helpers`.

- **Crypto operations (root)**: `generateRegistrationOptions` (the algorithms offered: `supportedAlgorithmIDs`, an allow-list of COSE ids read with this package's COSE table), `verifyRegistrationResponse` (verifies the attestation and accepts only listed ids), `verifyAuthenticationResponse` (the stored credential's COSE public key decides), `getDefaultSupportedAlgorithmIDs`, `MetadataService.initialize` and `new BaseMetadataService().initialize` (verify FIDO Metadata Service BLOBs, JWTs signed ES256 to ES512 or RS256 to RS512).
- **Crypto operations (`/helpers`)**: `verifySignature`, `isoCrypto.verify` (the COSE key decides, ML-DSA keys included), `decodeCredentialPublicKey`, `convertCOSEtoPKCS`, `validateCertificatePath`, `isCertRevoked`, `getCertificateInfo`, `verifyMDSBlob`.
- **COSE table**: -7 ES256, -8 EdDSA, -35 ES384, -36 ES512, -37/-38/-39 PS256/384/512, -47 ES256K, -48/-49/-50 ML-DSA-44/65/87, -257/-258/-259 RS256/384/512, -65535 RS1 (`esm/helpers/cose.d.ts:120-136`); also by `COSEALG` member name.
- **Defaults**: with no `supportedAlgorithmIDs`, both `generateRegistrationOptions` and `verifyRegistrationResponse` use `getDefaultSupportedAlgorithmIDs()`: `[-8, -7, -257]` (EdDSA, ES256, RS256), with `-48` (ML-DSA-44) first when the runtime's WebCrypto supports ML-DSA-44 (`esm/registration/generateRegistrationOptions.js:22-27,48`, `esm/registration/verifyRegistrationResponse.js:39`, `esm/services/settingsService.js:42-45`). So the default list depends on the runtime, not on code. `toHash` hashes with SHA-256 by default (`esm/helpers/toHash.js:6`).
- **Not public-key operations**: `toHash`, `isoCrypto.digest` (hashes), `isoCrypto.getRandomValues`, `generateChallenge`, `generateUserID` (random). Inert: `generateAuthenticationOptions`, the settings and convenience-metadata services, metadata lookups, the error classes, the decoders and the `cose.*`, `isoBase64URL.*`, `isoCBOR.*`, `isoUint8Array.*` helpers.
- **Limits**: `supportedAlgorithmIDs` holds numbers (`-7`, `-48`), string literals, or `COSEALG` members. The inventory looks those up in this package's COSE table (the number's decimal text, then the qualified member, then the member name). It does not hardcode COSE ids.
- Verified against @simplewebauthn/server 14.1.0 (`esm/index.d.ts`, `esm/helpers/index.d.ts`, `esm/helpers/cose.d.ts`, `esm/registration/*.js`, `esm/services/*.js`, `esm/metadata/verifyJWT.js`, `esm/helpers/iso/isoCrypto/verify.js`, `esm/helpers/toHash.js`); see `docs/security-models/verification/crypto-tier2.json`.

It knows only `@simplewebauthn/server`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
