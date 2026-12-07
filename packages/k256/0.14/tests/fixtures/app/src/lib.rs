use k256::ecdsa::signature::{Signer, Verifier};
use k256::ecdsa::{RecoveryId, Signature, SigningKey, VerifyingKey};
use k256::schnorr;
use k256::{ecdh, PublicKey};

pub fn keygen() -> SigningKey {
    SigningKey::generate()
}

pub fn sign(key: &SigningKey, msg: &[u8]) -> Signature {
    key.sign(msg)
}

pub fn recover(digest: sha3::Keccak256, sig: &Signature, id: RecoveryId) -> VerifyingKey {
    VerifyingKey::recover_from_digest(digest, sig, id).unwrap()
}

pub fn schnorr_sign(key: &schnorr::SigningKey, msg: &[u8]) -> schnorr::Signature {
    key.sign(msg)
}

pub fn agree(peer: &[u8]) -> usize {
    let secret = ecdh::EphemeralSecret::generate();
    let public = PublicKey::from_sec1_bytes(peer).unwrap();
    secret.diffie_hellman(&public).raw_secret_bytes().len()
}
