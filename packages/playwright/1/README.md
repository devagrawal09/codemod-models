# @codemod-models/playwright-1

Playwright: `page.goto(url)` and the API request context load the URL they are given.

`playwright().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sinks**: the URL of `page.goto`, `page.route`'s `fulfill`-free navigation helpers (`goto`, `waitForURL` is not one), and of `get`, `post`, `put`, `patch`, `delete`, `head`, `fetch` on an API request context.
- **Sensitive actions**: navigation and API requests are outbound requests.

It knows only `playwright`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 1.65.2; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
