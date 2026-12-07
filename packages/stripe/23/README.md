# @codemod-models/stripe-23

The Stripe SDK: resource methods that create, change or cancel something on the account.

`stripe().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `create`, `update`, `del`, `cancel`, `capture`, `confirm`, `pay`, `refund`, `voidInvoice`, `finalizeInvoice`, `sendInvoice`, `markUncollectible`, `incrementAuthorization`, `expire`, `reverse`, `close`, `attach`, `detach`, `approve`, `decline`, `reject`, `resume` on any resource, nested up to four levels (`checkout.sessions`, `v2.core.accounts`, `v2.core.accounts.persons`), are `payment`.
- **Guards**: `webhooks.constructEvent`, `webhooks.constructEventAsync`, `webhooks.signature.verifyHeader(Async)` and `parseEventNotification(Async)` throw (or reject) a `StripeSignatureVerificationError` when the signature does not match; they are listed on an instance and on the `Stripe` class (`Stripe.webhooks`). `constructEventWithoutVerification` and `parseEventNotificationWithoutVerification` check nothing.
- Verified against stripe 23.2.0 (`esm/stripe.esm.node.d.ts`, `esm/Webhooks.d.ts`, `esm/Webhooks.js`, `esm/resources/**/*.d.ts`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `stripe`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 23.2.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
