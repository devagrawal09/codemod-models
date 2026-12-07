# @codemod-models/ethers-6

ethers: Ethereum wallets and signatures. `Wallet`, `HDNodeWallet` and `SigningKey` are secp256k1 ECDSA, fixed by the library; hashes are symmetric.

`ethers().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `Wallet` (constructor, `createRandom`, `fromPhrase`, `fromEncryptedJson*`), `HDNodeWallet` (`createRandom`, `fromPhrase`, `fromMnemonic`, `fromSeed`, `fromExtendedKey`) and their `signMessage*`, `signTransaction`, `signTypedData`, `authorize*`, `encrypt*`; `SigningKey` (constructor, `sign`, `computeSharedSecret`, `computePublicKey`, `recoverPublicKey`); `verifyMessage`, `verifyTypedData`, `verifyAuthorization`, `recoverAddress`, `computeAddress`: secp256k1, fixed. A provider's signer (`BrowserProvider().getSigner()`) signs through the wallet: secp256k1 by the Ethereum protocol.
- Each API is also listed under the `ethers` namespace export (`ethers.Wallet`).
- **Out of scope**: `keccak256`, `sha256`, `sha512`, `ripemd160`, `computeHmac`, `pbkdf2`, `scrypt*`, `randomBytes`, `hashMessage`, `id`, the keystore JSON helpers (`scope: "symmetric"`).
- None of them is a guard: the verify calls return an address.
- Verified against ethers 6.17.0 (`lib.esm/ethers.d.ts`, `wallet/*.d.ts`, `crypto/signing-key.d.ts`, `hash/*.d.ts`, `transaction/address.d.ts`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `ethers`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 6.17.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
