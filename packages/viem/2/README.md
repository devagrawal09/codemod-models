# @codemod-models/viem-2

viem: Ethereum accounts and signatures. Its local accounts sign with secp256k1 ECDSA, fixed by the library; its wallet and public actions sign and verify through an Ethereum account.

`viem().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations** (`viem/accounts`): `generatePrivateKey`, `privateKeyToAccount`, `mnemonicToAccount`, `hdKeyToAccount`, `privateKeyToAddress`, `sign`, `signMessage`, `signTransaction`, `signTypedData`, `signAuthorization`, and the same methods of the accounts they return: secp256k1 ECDSA, fixed.
- **Crypto operations** (`viem`, `viem/utils`): `verifyMessage`, `verifyTypedData`, `verifyHash`, `recoverAddress`, `recoverMessageAddress`, `recoverTypedDataAddress`, `recoverPublicKey`, `recoverTransactionAddress`, `recoverAuthorizationAddress`, `verifyAuthorization`: secp256k1, fixed. Hashes (`keccak256`, `sha256`, `hashMessage`, `hashTypedData`) are symmetric.
- **Crypto operations** (`viem/actions`, wallet and public clients): `signMessage`, `signTransaction`, `signTypedData`, `signAuthorization`, `verifyMessage`, `verifyTypedData`, `verifyHash`, `verifySiweMessage`: the account decides; secp256k1 by the Ethereum protocol for an EOA.
- None of them is a guard: the verify calls return a boolean.
- Verified against viem 2.58.10 (`accounts/index.ts`, `index.ts`, `utils/index.ts`, `actions/index.ts`, `clients/decorators/*.ts`); see `docs/security-models/verification/crypto-kms.json`.

It knows only `viem`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 2.58.10; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
