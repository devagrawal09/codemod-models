# @codemod-models/asn1-js-5

asn1.js: an ASN.1 encoder and decoder. It defines and reads structures; it performs no key or signature operation.

`asn1Js().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- It has no public-key operation of its own, and the model says so (`none`).

It knows only `asn1.js`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 5.4.1; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
