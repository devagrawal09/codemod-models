# @codemod-models/openai-7

The OpenAI SDK: calls that send a request to the API on the account's key.

`openai().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `responses.create`, `chat.completions.create`, `completions.create`, `embeddings.create`, `images.generate`, `audio.*.create`, `files.create`, `fine_tuning.jobs.create` are outbound requests; `files.delete` (`files.del`) deletes.

It knows only `openai`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 7.69.0; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
