use aws_lc_rs::{agreement, kem, rsa, signature};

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

pub fn pq_sign() -> signature::PqdsaKeyPair {
    signature::PqdsaKeyPair::generate(&signature::ML_DSA_65_SIGNING).unwrap()
}

pub fn rsa_key() -> rsa::KeyPair {
    rsa::KeyPair::generate(rsa::KeySize::Rsa3072).unwrap()
}

pub fn ecdsa_p521() {
    let rng = aws_lc_rs::rand::SystemRandom::new();
    let _doc = signature::EcdsaKeyPair::generate_pkcs8(&signature::ECDSA_P521_SHA384_ASN1_SIGNING, &rng);
}
