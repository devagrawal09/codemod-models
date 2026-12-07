# @codemod-models/stripe-22

The Stripe SDK 22: resource methods that create, change or cancel something on the account.

`stripe().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `create`, `update`, `del`, `cancel`, `capture`, `confirm`, `pay`, `refund`, `voidInvoice`, `finalizeInvoice`, `sendInvoice`, `markUncollectible`, `incrementAuthorization`, `expire`, `reverse`, `close`, `attach`, `detach`, `approve`, `decline`, `reject`, `resume` on any resource, nested up to four levels (`checkout.sessions`, `v2.core.accounts.persons`), are `payment`.
- **Guards**: `webhooks.constructEvent`, `webhooks.constructEventAsync`, `webhooks.signature.verifyHeader(Async)` and `parseEventNotification(Async)` throw (or reject) a `StripeSignatureVerificationError` when the signature does not match; they are listed on an instance and on the `Stripe` class (`Stripe.webhooks`). `constructEventWithoutVerification` (on `webhooks` and, deprecated, on the instance) and `parseEventNotificationWithoutVerification` check nothing.
- Differences from the 23 model: the same exports, resource method names and webhook guards; in 22 a direct `webhooks.signature.verifyHeader(...)` without `tolerance` checks the signature but not the timestamp (`tolerance || 0`), and the instance still has the deprecated `constructEventWithoutVerification`.
- Verified against stripe 22.6.2 (`esm/stripe.esm.node.d.ts`, `esm/stripe.core.d.ts`, `esm/Webhooks.d.ts`, `esm/Webhooks.js`, `esm/resources/**/*.d.ts`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-crypto-auth.json`.

It knows only `stripe`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 22.6.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
