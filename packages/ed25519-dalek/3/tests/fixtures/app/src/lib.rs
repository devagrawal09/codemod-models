use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};
use rand_core::OsRng;

pub fn keygen() -> SigningKey {
    SigningKey::generate(&mut OsRng)
}

pub fn sign(key: &SigningKey, msg: &[u8]) -> Signature {
    key.sign(msg)
}

pub fn verify(public: &[u8; 32], msg: &[u8], sig: &Signature) -> bool {
    let key = VerifyingKey::from_bytes(public).unwrap();
    key.verify(msg, sig).is_ok()
}

pub fn verify_strict(key: &VerifyingKey, msg: &[u8], sig: &Signature) -> bool {
    key.verify_strict(msg, sig).is_ok()
}

pub fn digest(data: &[u8]) -> usize {
    ed25519_dalek::Sha512::digest(data).len()
}
