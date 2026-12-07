# @codemod-models/passport-jwt-4

passport-jwt: verifies with jsonwebtoken. algorithms is the allow-list; absent, jsonwebtoken's key-type default applies.

```ts
import { passportJwt } from "@codemod-models/passport-jwt-4";
const facts = passportJwt().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
