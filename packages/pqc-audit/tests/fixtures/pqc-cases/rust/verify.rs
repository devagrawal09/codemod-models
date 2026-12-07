use k256::ecdsa::{signature::Verifier, Signature, VerifyingKey};

pub const RELEASE_SIGNATURE_HEADER: &str = "x-example-release-signature-ed25519";

pub fn check(headers: &std::collections::HashMap<String, String>, key: &VerifyingKey, body: &[u8], sig: &Signature) -> bool {
    if headers.get(RELEASE_SIGNATURE_HEADER).is_none() {
        return false;
    }
    verify_body(key, body, sig)
}

fn verify_body(key: &VerifyingKey, body: &[u8], sig: &Signature) -> bool {
    key.verify(body, sig).is_ok()
}
