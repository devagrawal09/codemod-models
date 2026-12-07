# @codemod-models/paramiko-5

paramiko 5: SSH keys (RSA, ECDSA, Ed25519) and their signatures; SSH connections, whose key exchange is negotiated (ML-KEM-768 + X25519 first when available).

```ts
import { paramiko } from "@codemod-models/paramiko-5";
const libraries = paramiko().security();
```

Facts (`LibrarySecurity`, `ecosystem: "pypi"`, module `paramiko`):

- `RSAKey.generate(bits)`: no default size. `ECDSAKey.generate(curve=ec.SECP256R1(), bits=None)`: **P-256 by default** (the `absent` rule); `bits` (256/384/521) wins over `curve`.
- `RSAKey` / `ECDSAKey` / `Ed25519Key` (constructor, `from_private_key_file`, `from_private_key`): key import of that family; `PKey.from_path` / `from_type_string`: the file decides.
- `sign_ssh_data(data, algorithm=None)`: on an RSA key `rsa-sha2-512` unless `algorithm` says `rsa-sha2-256` (SHA-1 `ssh-rsa` signing is gone); ECDSA by the key's curve; Ed25519 fixed. `verify_ssh_sig` likewise. `asbytes` / `get_base64` export the public key; `write_private_key` / `write_private_key_file` export the private key (PEM by default). `RSAKey.public_numbers` exports e and n.
- `Agent().get_keys()` returns `AgentKey`s. The agent blob decides the type. `AgentKey.sign_ssh_data` asks the agent to sign.
- `SSHClient().connect`, `Transport`: a negotiated SSH key exchange. paramiko's preference is `mlkem768x25519-sha256` (when cryptography provides ML-KEM), `curve25519-sha256@libssh.org`, ECDH NIST P-256/384/521, then finite-field DH groups.

Verified against paramiko 5.1.0 (`paramiko/rsakey.py`, `ecdsakey.py`, `ed25519key.py`, `pkey.py`, `transport.py:195-226,320-340`, `kex_mlkem.py`, `client.py`). `tests/surface.json` is the package's public surface from `docs/security-models/verification/py-surface.py`. The record is `docs/security-models/verification/pypi-crypto.json`.
