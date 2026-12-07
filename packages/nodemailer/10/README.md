# @codemod-models/nodemailer-10

Nodemailer: `sendMail` sends a message through a transport.

`nodemailer().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Sensitive actions**: `createTransport(...).sendMail(...)` is `email`.
- **Switches**: `tls.rejectUnauthorized: false` in the transport options (TLS verification; `tls` is Node's `tls.ConnectionOptions`).
- Verified against nodemailer 10.6.3 (`dist/esm/nodemailer.d.ts`, `dist/esm/mailer/index.d.ts`, `dist/esm/smtp-connection/index.d.ts`); see `docs/security-models/verification/auth-middleware-actions.json`.

It knows only `nodemailer`. Where a value comes from, and what runs before a call, is for a workflow to combine.
The facts follow the library's documented API. The latest release when this was written was 10.6.3; each fact still
needs a check against that release's documentation and types before the package is published.

`tests/fixtures/app` is generated from the API table: it checks that each API path is reached from code of the
documented shape. It does not check that the table is complete.
