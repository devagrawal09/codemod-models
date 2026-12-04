# @codemod-models/openai-6

The OpenAI SDK 6: calls that send a request to the API on the account's key.

`openai().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `responses.create/parse/stream`, `chat.completions.create/parse/stream/runTools`, `completions.create`, `embeddings.create`, `images.generate/edit/createVariation`, `audio.speech/transcriptions/translations.create`, `files.create`, `uploads.create`, `batches.create`, `videos.create`, `fineTuning.jobs.create`, `moderations.create` are outbound requests; `files.delete` deletes.
- **Guards**: `webhooks.unwrap` and `webhooks.verifySignature` reject (the promise rejects) a webhook whose signature does not match.
- Same facts as the 7 model: 6.49.0 has every listed method, the same `OpenAI`, `AzureOpenAI` and `BedrockOpenAI` exports, and the same webhook verification (7 adds resources the model does not list). openai 6 has no `files.del` (that is 4.x).
- Verified against openai 6.49.0 (`index.d.ts`, `client.d.ts`, `resources/**/*.d.ts`, `resources/webhooks/webhooks.js`). The most-used major (docs/security-models/data/most-used-majors.json); see `docs/security-models/verification/majors-crypto-auth.json`.

It knows only `openai`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 6.49.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
