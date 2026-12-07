# @codemod-models/webrtc-0.21

WebRTC DTLS certificates and policy. Includes explicit certificate and key creation, PKCS#8/PEM import and PEM export, signing with an existing provider-owned key, and certificate, verification and cipher-suite configuration. `PeerConnectionBuilder::new()` does no crypto. `build()` can generate an ECDSA P-256 identity if no certificate was provided; it does not perform the peer's DTLS key agreement.

```ts
import { webrtc } from "@codemod-models/webrtc-0.21";
const facts = webrtc().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
