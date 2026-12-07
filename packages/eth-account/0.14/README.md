# @codemod-models/eth-account-0.14

eth-account 0.14 (`from eth_account import Account`). `Account.create()` and `sign_message` / `sign_transaction` / `sign_typed_data` are **secp256k1**. There is no other curve and no post-quantum algorithm.

```ts
import { ethAccount } from "@codemod-models/eth-account-0.14";
const libraries = ethAccount().security();
```

Verified against eth-account 0.14.0 (`eth_account/account.py:135,160`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
