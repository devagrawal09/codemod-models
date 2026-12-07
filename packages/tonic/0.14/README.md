# @codemod-models/tonic-0.14

gRPC client and server transport TLS policy.

```ts
import { tonic } from "@codemod-models/tonic-0.14";
const crates = tonic().security();
```

Models `ClientTlsConfig` trust roots, server name, and client identity; `ServerTlsConfig` server identity and client trust; and `Endpoint::tls_config` / `Server::tls_config`. Trusted-root selection and attaching a TLS configuration do not prove a negotiated group or a completed handshake. `Certificate::from_pem` and `Identity::from_pem` are containers, not parse sites. Ordinary gRPC and endpoint network tuning are not crypto operations.

API references: [1](https://docs.rs/tonic/0.14.6/tonic/transport/struct.ClientTlsConfig.html), [2](https://docs.rs/tonic/0.14.6/tonic/transport/struct.Endpoint.html), [3](https://docs.rs/tonic/0.14.6/tonic/transport/struct.ServerTlsConfig.html).
