use ring::signature::{self, Ed25519KeyPair, KeyPair, UnparsedPublicKey};
use ring::{digest, rand};

pub fn sign(pkcs8: &[u8], msg: &[u8]) -> Vec<u8> {
    let pair = Ed25519KeyPair::from_pkcs8(pkcs8).unwrap();
    pair.sign(msg).as_ref().to_vec()
}

pub fn verify(public_key: &[u8], msg: &[u8], sig: &[u8]) -> bool {
    let key = UnparsedPublicKey::new(&signature::ECDSA_P256_SHA256_ASN1, public_key);
    key.verify(msg, sig).is_ok()
}

pub fn verify_rsa(public_key: &[u8], msg: &[u8], sig: &[u8]) -> bool {
    signature::UnparsedPublicKey::new(&signature::RSA_PKCS1_2048_8192_SHA256, public_key).verify(msg, sig).is_ok()
}

pub fn hash(data: &[u8]) -> Vec<u8> {
    let _rng = rand::SystemRandom::new();
    digest::digest(&digest::SHA256, data).as_ref().to_vec()
}

pub fn same(a: &[u8], b: &[u8]) -> bool {
    ring::deprecated_constant_time::verify_slices_are_equal(a, b).is_ok()
}
