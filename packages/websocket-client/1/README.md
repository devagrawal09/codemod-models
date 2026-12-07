# websocket-client 1.x

Security facts for the Python distribution `websocket-client` (`import websocket`), verified against 1.9.2. Not the Python package `websockets` or the npm package `ws`.

```ts
import { websocketClient } from "@codemod-models/websocket-client-1";

const libraries = websocketClient().security();
```

- `create_connection(url, **options)`, `WebSocket(..., sslopt=...).connect(url)` and `WebSocketApp(url).run_forever(..., sslopt=...)` can configure TLS for `wss://`. The low-level constructor stores its TLS options; `connect` does not take them directly.
- For its own TLS context, the library defaults to `ssl.PROTOCOL_TLS_CLIENT`, `ssl.CERT_REQUIRED` and hostname verification. It uses the platform trust store unless a CA file or directory is configured, including through `WEBSOCKET_CLIENT_CA_BUNDLE`. A supplied `SSLContext` owns verification, trust, client certificates and TLS policy.
- `sslopt` can change certificate and hostname verification and the TLS protocol. It also accepts CA locations, a client certificate/key via `certfile`/`keyfile`/`password` or `cert_chain`, and SSL context settings including `ciphers` and `ecdh_curve`. A hostname override changes the name used for SNI and verification; `do_handshake_on_connect=False` defers the handshake.
- These are TLS configuration candidates, not proof that TLS ran or that a particular key or algorithm was used. `ws://` is plaintext and supplying a preconnected socket bypasses the library's TLS wrapper. The WebSocket Upgrade's SHA-1 accept hash is not public-key crypto.

See [verification](VERIFICATION.md) for the published source and checks.
