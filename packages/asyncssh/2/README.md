# @codemod-models/asyncssh-2

asyncssh 2. `generate_private_key(alg_name)` makes an SSH key. `ssh-rsa` is 2048 bits and exponent 65537 unless `key_size` is passed; `ssh-dss` is fixed at 1024. `connect()` with no `kex_algs` negotiates. The default list starts with `mlkem768x25519-sha256` (ML-KEM-768 + X25519) when ML-KEM and Curve25519 are available, then `mlkem768nistp256-sha256`, `mlkem1024nistp384-sha384`, `sntrup761x25519-sha512`, `curve25519-sha256`.

```ts
import { asyncssh } from "@codemod-models/asyncssh-2";
const libraries = asyncssh().security();
```

Verified against asyncssh 2.24.2 (`asyncssh/public_key.py:3066-3085`, `asyncssh/kex_dh.py:755-775`, `asyncssh/connection.py` `connect` `kex_algs=()`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto-tier2.json`.
