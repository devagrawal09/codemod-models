# @codemod-models/openidconnect-4

openidconnect: ID token verification. Default allow-list is RS256; discovery can replace it.

```ts
import { openidconnect } from "@codemod-models/openidconnect-4";
const facts = openidconnect().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
