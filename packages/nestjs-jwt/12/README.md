# @codemod-models/nestjs-jwt-12

@nestjs/jwt: `JwtService` signs and verifies with jsonwebtoken; each call's options are merged over the module's `signOptions` / `verifyOptions`, and with no algorithm anywhere tokens are signed HS256.

`nestjsJwt().security()` returns the library's facts for the security models (`@codemod-models/security-facts-1`):

- **Crypto operations**: `JwtService().sign` and `JwtService().signAsync` (`options.header.alg`, then `options.algorithm`, then the options of the `new JwtService(...)` that made the receiver), `JwtService().verify` and `JwtService().verifyAsync` (`options.algorithms` allow-list, then the key in `options.publicKey`). `JwtService().decode` does no cryptography.
- **Module defaults**, recorded as `other` operations where they are written: `JwtModule.register(options)` and `new JwtService(options)` (`signOptions.header.alg`, then `signOptions.algorithm`; for `register` also the `verifyOptions.algorithms` allow-list when no sign algorithm is set). `JwtModule.registerAsync` is listed with no rule: its options come from `useFactory`/`useClass`/`useExisting` at run time.
- **Guards**: `JwtService().verify` throws and `JwtService().verifyAsync` rejects on an invalid token (they call `jsonwebtoken.verify`, `dist/jwt.service.js:60-79`).
- **Types**: a receiver declared `JwtService` (Nest's constructor injection, `constructor(private jwt: JwtService)`) is `JwtService()`.
- **Defaults** (from source): every call merges its options over the module's (`dist/jwt.service.js:24,41,61,71,83-94`) and passes them to jsonwebtoken (`:38,56,68,76`). @nestjs/jwt sets no algorithm of its own, so with no `algorithm` in the call or the module, jsonwebtoken 9.0.3 (the pinned dependency, `package.json:64`) signs **HS256** (`sign.js:97-101`) and rejects an RSA or EC private key for it (`sign.js:126-127`); with no `algorithms` on verify it picks the allow-list from the key type (`verify.js:132-141`). The receiver's maker is followed only when it is a `new JwtService(...)` in reach. An injected `JwtService` gets its options from `@Inject(JWT_MODULE_OPTIONS)` (`dist/jwt.service.js:116-120`), which `JwtModule.register` provides. That link is Nest's injector, not a call the workflow can follow, so `JwtService().sign` has no absent rule: taking HS256 would be wrong when the module set another algorithm.
- **Inert**: `JsonWebTokenError`, `TokenExpiredError`, `NotBeforeError` (re-exported from jsonwebtoken), `WrongSecretProviderError`.
- 12 is the latest major and ESM-only (`package.json:4`, `dist/index.js`); its API is the same as 11's except for typed `decode` overloads and `jwt.Secret` option types. 11 is the most-used major (`@codemod-models/nestjs-jwt-11`).
- Verified against @nestjs/jwt 12.0.5 (`dist/index.d.ts`, `dist/jwt.service.d.ts`, `dist/jwt.service.js`, `dist/jwt.module.d.ts`, `dist/jwt.module.js`, `dist/interfaces/jwt-module-options.interface.d.ts`, `package.json`) and jsonwebtoken 9.0.3 (`sign.js`, `verify.js`); see docs/security-models/verification/crypto-tier2.json.

It knows only `@nestjs/jwt`. Where a value comes from, and what runs before a call, is for a workflow to combine.

`tests/fixtures/app` checks that each API path is reached from code of the documented shape: module registration,
an injected `JwtService`, a constructed one through a namespace import and an aliased named import. It does not
check that the table is complete.
