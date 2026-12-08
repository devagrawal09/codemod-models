# @codemod-models/ironrdp-tokio-0.12

Rust security facts for the `ironrdp_tokio::connect_finalize` re-export. In
[0.12.0](https://docs.rs/ironrdp-tokio/0.12.0/src/ironrdp_tokio/lib.rs.html),
it forwards the caller-supplied server public key to
[CredSSP](https://docs.rs/ironrdp-async/0.12.0/src/ironrdp_async/connector.rs.html)
only when the negotiated RDP connector state selects it. The observable call
is RDP finalization (`other`); this neither proves NLA ran nor establishes
TLS peer-certificate validation or an algorithm.
