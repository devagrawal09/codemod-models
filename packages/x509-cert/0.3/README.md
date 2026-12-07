# @codemod-models/x509-cert-0.3

x509-cert: certificate and CSR builder. The caller supplies the signer; no default algorithm.

```ts
import { x509Cert } from "@codemod-models/x509-cert-0.3";
const facts = x509Cert().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
