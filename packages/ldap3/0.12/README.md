# @codemod-models/ldap3-0.12

ldap3: LDAP client. No public-key operation of its own. TLS verification is on unless set_no_tls_verify(true).

```ts
import { ldap3 } from "@codemod-models/ldap3-0.12";
const facts = ldap3().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
