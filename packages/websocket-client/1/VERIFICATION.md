# Verification: websocket-client 1.9.2

Warpgate's Round 2 checkout imports `create_connection` from `websocket` in `tests/test_http_websocket.py:5–9`, passes `sslopt` at lines 64 and 120, and declares `websocket-client = "^1.3.3"` in `tests/pyproject.toml:16`. `tests/poetry.lock:2547–2555` resolves it to **1.9.2**.

Downloaded the [PyPI 1.9.2 source distribution](https://files.pythonhosted.org/packages/d8/cb/a5abcc2891249f393827c650c6296660ce40374ac22d99ab9aea41f9d2a2/websocket_client-1.9.2.tar.gz). Its SHA-256 `0fcb57545848be86992e128218fd96dd87a6769ffdb1a968dff79632b85604d0` matches both the Poetry lock and the [PyPI release metadata](https://pypi.org/pypi/websocket-client/1.9.2/json).

| Published source (under `websocket/`) | What it establishes |
| --- | --- |
| `__init__.py:18–28`, `_core.py:42,92–111,654–735`, `_app.py:53–77,261–281` | Root exports, the constructor signatures, and `sslopt` as a keyword for `create_connection`, third argument for `WebSocket`, and second argument for `run_forever`. |
| `_core.py:278–301`, `_app.py:349–350,408–438` | The low-level connection uses the constructor's stored options. The app loop passes its options into the same constructor and forwards any prepared socket. |
| `_url.py:42–72`, `_http.py:99–167` | Direct, HTTP-tunneled, and SOCKS connections wrap secure URLs in TLS, except when the caller supplies a preconnected socket. |
| `_http.py:252–368` | The default context is `PROTOCOL_TLS_CLIENT` with certificate and hostname checks, platform trust unless overridden, and SNI based on the URL host unless overridden. `CERT_NONE` without explicit hostname checking disables both checks; explicitly asking for both `CERT_NONE` and hostname checking raises. `CERT_OPTIONAL` does not disable certificate checks for a client. A custom context bypasses construction and verification/trust/client-certificate/cipher/curve setup, but still receives the wrap arguments (hostname, handshake-on-connect and ragged EOF policy). Client certificate/key and negotiated algorithms cannot be read solely from the API call. |
| `_handshake.py:206–219` | SHA-1 here validates the Upgrade accept value, not a TLS certificate or public-key signature. |

From this package directory, with `UPSTREAM` pointing at the extracted sdist:

```sh
node --input-type=module -e 'import model from "./src/index.ts"; console.log(JSON.stringify(model().security()[0]))' \
  | PYTHONPATH="$UPSTREAM" python3 tests/check-upstream.py
CODEMOD_BIN="$STACK_CLI" node --test --test-concurrency=1 tests/*.test.ts
```

The offline source check resolved every modeled API against the actual exports and exercised TLS context setup without making network connections. The serial Node suite passed 3 tests with 0 skips using the Codemod 2.1 stack CLI (SHA-256 `e0758284233a822e77e175c6475f87624c84140f38768ccf7fff7854bb943878`).

The unmodified Warpgate file still hits a Python reader gap: `from websocket import (...)` is not resolved. Flattening only that import in a temporary copy (keeping line numbers) resolves both calls at 61 and 117 as `needs_validation` TLS configuration. The Python inventory does not consume `ConfigSwitch` facts, so these candidates are not standalone reports of verification being disabled on lines 64 and 120.
