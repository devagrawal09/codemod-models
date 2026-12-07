# @codemod-models/wtransport-0.7

WebTransport client/server TLS policy and QUIC config.

```ts
import { wtransport } from "@codemod-models/wtransport-0.7";
const crates = wtransport().security();
```

Reports typed builder calls that choose client certificate policy or carry an explicit TLS/QUIC config. Native root selection, certificate hash pinning and disabling certificate validation are distinct TLS policies, not evidence of a handshake or algorithm. Socket binding, builder allocation, and finishing an already configured builder are not separate cryptographic operations.

API references: [1](https://docs.rs/wtransport/0.7.1/wtransport/config/struct.ClientConfigBuilder.html), [2](https://docs.rs/wtransport/0.7.1/wtransport/config/struct.ServerConfigBuilder.html).
