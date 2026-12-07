# @codemod-models/ssh2-1

ssh2: SSH client, server, key generation and agents; which calls generate, read or use keys and which key exchange each connection offers.

`ssh2().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `utils.generateKeyPair` and `utils.generateKeyPairSync` (the key type `rsa`, `ecdsa` or `ed25519`, and `bits`); `utils.parseKey` and the parsed key's `sign`, `verify`, `getPrivatePEM`, `getPublicPEM`, `getPublicSSH` (the key material decides); `Client().connect(config)`, `new Server(config)`, `new HTTPAgent(config)`, `new HTTPSAgent(config)` (SSH connections: the `algorithms.kex` allow-list, read with ssh2's own table of key exchange names); the agent clients `OpenSSHAgent`, `PageantAgent`, `CygwinAgent`, `createAgent` and `sign` on them and on `AgentProtocol` (the agent holds the key, recorded as `managed: "ssh-agent"`).
- **Defaults**:
  - Key generation has no default size: `rsa` and `ecdsa` throw without an integer `bits` (`lib/keygen.js:30-44`); `ecdsa` takes `bits` 256, 384 or 521 and picks prime256v1, secp384r1 or secp521r1 (`keygen.js:46-58`), so the size read from `bits` is the curve size; `ed25519` ignores `bits`.
  - Without `algorithms.kex` a connection offers ssh2's default list (`lib/protocol/constants.js:35-54`): `curve25519-sha256@libssh.org`, `curve25519-sha256` (when Node has X25519), `ecdh-sha2-nistp256`, `ecdh-sha2-nistp384`, `ecdh-sha2-nistp521`, `diffie-hellman-group-exchange-sha256`, `diffie-hellman-group14-sha256`, `diffie-hellman-group15-sha512` to `group18-sha512`. ssh2 1.17.0 has no post-quantum key exchange (no `sntrup761x25519-sha512`, no `mlkem768x25519-sha256`): every SSH connection it makes is quantum-vulnerable in its key exchange.
  - Host key algorithms default to `ssh-ed25519`, `ecdsa-sha2-nistp256/384/521`, `rsa-sha2-512`, `rsa-sha2-256`, `ssh-rsa` (`constants.js:64-73`); `ssh-dss` and `diffie-hellman-group1-sha1`/`group14-sha1`/`group-exchange-sha1` are supported only when listed.
  - A parsed key's `sign(data)` without a hash uses the key's own: SHA-1 for an `ssh-rsa` key (`lib/protocol/keyParser.js:686,909`), SHA-256/384/512 for ECDSA by curve.
- **Inert**: `new Client()` (its configuration is given to `connect`), `new AgentProtocol()`, a parsed key's `equals`, `utils.sftp.*` helpers.
- Not in the table: the cipher, MAC and compression lists (symmetric), and the client's `hostVerifier` (without one, ssh2 accepts any host key, `lib/client.js:273-287`); a key exchange list given as `{ append, prepend, remove }` is not read.
- Verified against ssh2 1.17.0 (`lib/index.js`, `lib/keygen.js`, `lib/protocol/constants.js`, `lib/protocol/keyParser.js`, `lib/client.js`, `lib/server.js`, `lib/http-agents.js`, `lib/agent.js`) and @types/ssh2 1.15.6; see docs/security-models/verification/crypto-tier2.json.

It knows only `ssh2`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape, through a namespace import and named imports (`import { Client as SshClient, utils }`). It does not
check that the table is complete.
