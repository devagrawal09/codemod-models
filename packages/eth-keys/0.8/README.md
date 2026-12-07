# @codemod-models/eth-keys-0.8

eth-keys 0.8 (`import eth_keys`, usually `from eth_keys import keys`). Keys are secp256k1. `keys.PrivateKey(secret)` imports 32 bytes; `sign_msg` hashes with keccak256 and signs. `KeyAPI.ecdsa_sign` / `ecdsa_verify` are the same curve.

```ts
import { ethKeys } from "@codemod-models/eth-keys-0.8";
const libraries = ethKeys().security();
```

`keys` is a `KeyAPI` instance (`main.py:112`) whose `PrivateKey` and `PublicKey` are `datatypes.PrivateKey` and `datatypes.PublicKey`. There is no key-generation call in this package and no other curve.

Verified against eth-keys 0.8.0 (`eth_keys/__init__.py`, `eth_keys/main.py`, `eth_keys/datatypes.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
