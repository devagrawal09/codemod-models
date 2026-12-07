# @codemod-models/anthropic-ai-sdk-1

The Anthropic SDK: calls that send a request to the API on the account's key.

`anthropicAiSdk().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `messages.create`, `messages.parse`, `messages.stream`, `messages.batches.create`, `messages.countTokens` and the beta equivalents (with `beta.messages.toolRunner`) are outbound requests. The SDK has no `completions` resource at 1.x.
- Verified against @anthropic-ai/sdk 1.17.0 (`client.d.ts`, `resources/messages/*.d.ts`, `resources/beta/messages/messages.d.ts`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `@anthropic-ai/sdk`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.17.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
