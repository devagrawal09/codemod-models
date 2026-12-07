# @codemod-models/oauth4webapi-3

oauth4webapi: JWS sign and verify. ID token checks fall back to RS256; RSA keygen defaults to 2048 bits.

```ts
import { oauth4webapi } from "@codemod-models/oauth4webapi-3";
const facts = oauth4webapi().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
