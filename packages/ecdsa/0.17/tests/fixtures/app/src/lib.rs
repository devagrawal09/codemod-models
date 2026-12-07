use ecdsa::{Signature, SigningKey};

fn encode(key: &SigningKey<p256::NistP256>, signature: &Signature<p256::NistP256>) {
    let _ = key.to_bytes();
    let _ = signature.to_der();
}

struct Local;
impl Local {
    fn to_bytes(&self) {}
    fn to_der(&self) {}
}
fn unrelated(local: &Local) {
    local.to_bytes();
    local.to_der();
}
