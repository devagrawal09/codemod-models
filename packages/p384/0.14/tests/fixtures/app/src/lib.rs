use p384::ecdh::EphemeralSecret;
use p384::ecdsa::signature::{Signer, Verifier};
use p384::ecdsa::{Signature, SigningKey, VerifyingKey};
use p384::PublicKey;

pub fn sign(key: &SigningKey, msg: &[u8]) -> Signature {
    key.sign(msg)
}

pub fn verify(bytes: &[u8], msg: &[u8], sig: &Signature) -> bool {
    let key = VerifyingKey::from_sec1_bytes(bytes).unwrap();
    key.verify(msg, sig).is_ok()
}

pub fn agree(peer: &[u8]) -> usize {
    let secret = EphemeralSecret::generate();
    let public = PublicKey::from_sec1_bytes(peer).unwrap();
    secret.diffie_hellman(&public).raw_secret_bytes().len()
}

pub fn keygen() -> SigningKey {
    SigningKey::generate()
}

pub fn bytes_len() -> usize {
    p384::FieldBytes::default().len()
}
