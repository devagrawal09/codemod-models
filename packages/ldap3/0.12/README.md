# @codemod-models/ldap3-0.12

ldap3: LDAP client. No public-key operation of its own. The model covers sync and async connection entry points, LDAPS and StartTLS settings, `set_connector` for native-tls, and `set_config` for rustls. Verification is on by default with crate-built settings; `set_no_tls_verify(true)` changes those settings, not verification in a caller-supplied connector or config. Plain `ldap://` without StartTLS does not negotiate TLS.

```ts
import { ldap3 } from "@codemod-models/ldap3-0.12";
const facts = ldap3().security();
```

Verified against [ldap3 0.12.1 source](https://docs.rs/crate/ldap3/0.12.1/source/src/) (`conn.rs`, `sync.rs`).
