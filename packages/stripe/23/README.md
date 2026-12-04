# @codemod-models/stripe-23

The Stripe SDK: resource methods that create, change or cancel something on the account.

`stripe().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `create`, `update`, `del`, `cancel`, `capture`, `confirm`, `pay`, `refund`, `void*` on any resource (also nested ones such as `checkout.sessions`) are `payment`.
- **Guards**: `webhooks.constructEvent` and `constructEventAsync` reject a request whose signature does not match.

It knows only `stripe`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 23.2.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
