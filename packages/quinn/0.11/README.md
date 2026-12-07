# @codemod-models/quinn-0.11

QUIC public TLS configuration and rustls adapters.

```ts
import { quinn } from "@codemod-models/quinn-0.11";
const crates = quinn().security();
```

Models the rustls `QuicClientConfig` and `QuicServerConfig` conversions, Quinn client/server crypto configuration, and installation of an explicit client config on an endpoint. TLS 1.3 algorithms are negotiated; these calls do not establish which provider or group a connection uses. Creating a socket or tuning QUIC transport is not reported as TLS configuration.

API references: [1](https://docs.rs/quinn/0.11.9/quinn/crypto/rustls/struct.QuicServerConfig.html), [2](https://docs.rs/quinn/0.11.9/quinn/struct.ServerConfig.html), [3](https://docs.rs/quinn/0.11.9/quinn/struct.ClientConfig.html).
