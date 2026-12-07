# @codemod-models/solana-web3.js-3

@solana/web3.js: Ed25519 keypairs and signatures. Keypair.generate makes a 32-byte seed.

```ts
import { solanaWeb3 } from "@codemod-models/solana-web3.js-3";
const facts = solanaWeb3().security();
```

Verified against the package source downloaded for this model. Facts cite that source in `src/index.ts`.
