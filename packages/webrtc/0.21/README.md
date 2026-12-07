# @codemod-models/webrtc-0.21

webrtc: DTLS certificates. With none configured, the connection generates ECDSA P-256.

```ts
import { webrtc } from "@codemod-models/webrtc-0.21";
const facts = webrtc().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
