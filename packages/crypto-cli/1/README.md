# @codemod-models/crypto-cli-1

Tool model: signing, key generation and verification done by command-line tools in build scripts and CI files
(`Makefile`, `justfile`, `Dockerfile`, `*.sh`, `*.yml`, ...).

```ts
import { cryptoCli } from "@codemod-models/crypto-cli-1";
const records = cryptoCli().commands(file.path, file.text);
```

Each record says the tool, the command, the operation and what the command line fixes (family, algorithm, curve, key
size). It is `confirmable` only when the line fixes all of them, and otherwise `needs_validation` with the reason.

This is a text match on one logical line (a trailing backslash continues it). There is no semantic lookup for shell,
Make or YAML. A key file written by `openssl genrsa -out F` earlier in the same file gives its algorithm to a later
command that signs with `-key F`.

Tools: `openssl` (genrsa, genpkey, ecparam, req, ca, x509, dgst, pkeyutl, rsautl, dhparam, gendsa, cms, smime, ts),
`ssh-keygen`, `minisign` / `rsign`, `cosign`, `gpg`, `codesign`, `signtool`, `jarsigner`, `apksigner`, `gitsign`,
`security import`, `npm publish --provenance`, `gh attestation`, and the GitHub actions that sign or mint app tokens.

`classifyProcessArgv(argv)` handles direct process launches without treating arguments as shell
text. It recognizes explicit `ssh-keygen` key types and `openssl genpkey` algorithms. A dynamic
value (`null`) is accepted only for a known non-selector option operand, such as an output path.
The returned API label never includes those operands. The caller must establish the executable
and prove a direct launch (for example, a resolved `subprocess.run([...])` with no shell).
