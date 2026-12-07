# @codemod-models/lettre-0.11

lettre: SMTP. TLS defaults to native-tls, minimum TLS 1.2. DKIM (optional feature) is RSA SHA-256 or Ed25519, caller-picked.

```ts
import { lettre } from "@codemod-models/lettre-0.11";
const facts = lettre().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
