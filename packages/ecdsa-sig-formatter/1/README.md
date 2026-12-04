# @codemod-models/ecdsa-sig-formatter-1

ecdsa-sig-formatter: converts ECDSA signatures between DER and JOSE; the `alg` argument names the curve.

`ecdsaSigFormatter().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `derToJose`, `joseToDer` (ECDSA signature handling; the `alg` argument).

It knows only `ecdsa-sig-formatter`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.0.11; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
