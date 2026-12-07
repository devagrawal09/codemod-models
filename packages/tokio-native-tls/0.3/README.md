# @codemod-models/tokio-native-tls-0.3

tokio-native-tls: async wrapper around native-tls. Sets no cipher, version or certificate.

```ts
import { tokioNativeTls } from "@codemod-models/tokio-native-tls-0.3";
const facts = tokioNativeTls().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
