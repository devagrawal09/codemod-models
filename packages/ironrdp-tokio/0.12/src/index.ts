import type { LibrarySecurity } from "@codemod-models/security-facts-1";

const NOTE = "RDP connection finalization consumes the caller-supplied server public key only in the negotiated CredSSP/NLA branch. This call does not establish TLS peer-certificate validation.";

export function ironrdpTokio() {
  return {
    security: (): LibrarySecurity[] => [{
      library: { name: "ironrdp-tokio", ecosystem: "crates", modules: ["ironrdp_tokio"], modeledFor: "0.12.x" },
      rust: {
        crate: "ironrdp_tokio",
        kind: "multi",
        note: NOTE,
        exports: ["connect_finalize"],
        notPublicKey: "^(?!(?:::)?ironrdp_tokio::connect_finalize$).",
      },
      crypto: [{ api: "connect_finalize", operation: "other", protocol: "RDP", note: NOTE }],
    }],
  };
}

export default ironrdpTokio;
