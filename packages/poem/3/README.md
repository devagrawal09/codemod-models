# @codemod-models/poem-3

Poem 3.1.12 `src/listener/rustls.rs`: `RustlsCertificate::{cert,key}` store bytes, which are parsed later by `create_certificate_key`.

No particular key type, certificate algorithm, or negotiated cipher suite is inferred.
