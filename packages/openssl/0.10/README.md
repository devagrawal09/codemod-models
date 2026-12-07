# @codemod-models/openssl-0.10

openssl: public-key parts of the OpenSSL bindings (rsa, ec, dsa, dh, pkey, sign, derive, encrypt, x509, ssl). The key decides sign, verify, derive and encrypt; the call that makes a key names it.

```ts
import { openssl } from "@codemod-models/openssl-0.10";
const crates = openssl().security();
```

Public-key parts only. Crypto facts for the crypto inventory's Rust pass (`cryptoInventory().scanRust`): the crate as a `use` path writes it (`openssl`), its kind (`multi`), the constants that name a key's algorithm where it is made (`Rsa::generate(2048)`, `Nid::X9_62_PRIME256V1`, `PKey::generate_ed25519`, `KeyType::ML_DSA_65`, `Dh::get_2048_256`, ...), the TLS builder methods (`set_verify`, `set_min_proto_version`, `set_groups_list`, `set_cipher_list`, ...), and the symmetric, hash and utility modules that are not public-key APIs.

Who decides the algorithm: the call that makes a key (`rsa`, `ec`, `dsa`, `dh`, `pkey` constructors) names it; `sign::Signer`/`Verifier`, `derive::Deriver`, `encrypt::Encrypter`/`Decrypter`, `ecdsa::EcdsaSig` and `x509` signing take it from the key (`fromKey`); TLS negotiates, within the lists the code passes as strings (`set_groups_list("X25519MLKEM768:X25519")`).

`switches`: `set_verify(SslVerifyMode::NONE)` (and `set_verify_callback`) on `SslContextBuilder`, `SslConnectorBuilder`, `SslAcceptorBuilder` and `Ssl`; `verify_hostname(false)`; `set_min_proto_version(None)` or an SSL3 / TLS 1.0 / TLS 1.1 floor.

The TLS factories declare their actual result types, including the fallible context, connector, and acceptor builders. Connector and acceptor builders expose the context's trust-store, group, signature, and cipher list setters through `DerefMut`. Installing a trust store is TLS configuration, not a certificate verification call. TLS 1.3 cipher suite lists only select symmetric algorithms; unlike the TLS 1.2 cipher list they do not set key exchange or signature algorithms.

Symmetric and hash modules (`symm`, `aes`, `cipher`, `hash`, `sha`, `md`, `kdf`, `pkcs5`, ...) are one `scope: "symmetric"` fact each, not enumerated.

Verified against openssl 0.10.82 (`src/lib.rs`, `src/rsa.rs`, `src/ec.rs`, `src/ecdsa.rs`, `src/dsa.rs`, `src/dh.rs`, `src/pkey.rs`, `src/sign.rs`, `src/derive.rs`, `src/encrypt.rs`, `src/x509/mod.rs`, `src/ssl/mod.rs`, `src/ssl/connector.rs`, `src/nid.rs`). The record is `docs/security-models/verification/crates.json`.
