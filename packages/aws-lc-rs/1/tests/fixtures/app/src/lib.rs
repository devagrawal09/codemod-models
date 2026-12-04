use aws_lc_rs::{agreement, kem, signature};

pub fn exchange() {
    let rng = aws_lc_rs::rand::SystemRandom::new();
    let _key = agreement::EphemeralPrivateKey::generate(&agreement::X25519, &rng);
}

pub fn post_quantum() {
    let _key = kem::DecapsulationKey::generate(&kem::ML_KEM_768);
}

pub fn verify(public_key: &[u8], msg: &[u8], sig: &[u8]) -> bool {
    let key = signature::UnparsedPublicKey::new(&signature::ECDSA_P384_SHA384_ASN1, public_key);
    key.verify(msg, sig).is_ok()
}
