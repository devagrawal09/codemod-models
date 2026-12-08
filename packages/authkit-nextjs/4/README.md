# @codemod-models/authkit-nextjs-4

@workos-inc/authkit-nextjs: the 4.6.4 JWT verification paths use a fixed allow-list (RS256, ES256, ES384, ES512, EdDSA).

```ts
import { authkitNextjs } from "@codemod-models/authkit-nextjs-4";
const facts = authkitNextjs().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.

In [4.3.0](https://registry.npmjs.org/@workos-inc/authkit-nextjs/-/authkit-nextjs-4.3.0.tgz), `withAuth` unseals the middleware's session header, uses `decodeJwt` to read claims, and compares the token's subject with the sealed user ID. None of those steps verifies the JWT signature. The distinct middleware path calls `jwtVerify(accessToken, JWKS())`, without the 4.6.4 allow-list (`src/session.ts:214,529–588,636–651`). A `withAuth` call alone is not a JWT verification finding.
