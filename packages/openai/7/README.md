# @codemod-models/openai-7

The OpenAI SDK: calls that send a request to the API on the account's key.

`openai().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `responses.create/parse/stream`, `chat.completions.create/parse/stream/runTools`, `completions.create`, `embeddings.create`, `images.generate/edit/createVariation`, `audio.speech/transcriptions/translations.create`, `files.create`, `uploads.create`, `batches.create`, `videos.create`, `fineTuning.jobs.create`, `moderations.create` are outbound requests; `files.delete` deletes.
- **Guards**: `webhooks.unwrap` and `webhooks.verifySignature` reject (the promise rejects) a webhook whose signature does not match.
- openai 7 names the fine-tuning resource `fineTuning` and has no `files.del`.
- Verified against openai 7.69.0 (`client.d.ts`, `resources/**/*.d.ts`, `resources/webhooks/webhooks.js`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `openai`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 7.69.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
