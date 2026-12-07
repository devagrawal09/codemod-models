use p256::ecdh::EphemeralSecret;
use p256::ecdsa::signature::{Signer, Verifier};
use p256::ecdsa::{Signature, SigningKey, VerifyingKey};
use p256::PublicKey;

pub fn sign(key: &SigningKey, msg: &[u8]) -> Signature {
    key.sign(msg)
}

pub fn verify(bytes: &[u8], msg: &[u8], sig: &Signature) -> bool {
    let key: VerifyingKey = VerifyingKey::from_sec1_bytes(bytes).unwrap();
    key.verify(msg, sig).is_ok()
}

pub fn agree(peer: &[u8]) -> usize {
    let secret: EphemeralSecret = EphemeralSecret::generate();
    let public = PublicKey::from_sec1_bytes(peer).unwrap();
    secret.diffie_hellman(&public).raw_secret_bytes().len()
}

pub fn legacy_keygen() -> SigningKey {
    SigningKey::random(&mut rand_core::OsRng)
}

// An already-imported ECDSA key can be encoded in either SEC1 representation.
pub fn uncompressed(key: &VerifyingKey) -> (Vec<u8>, Vec<u8>) {
    let point = key.to_sec1_point(false);
    (point.x().unwrap().to_vec(), point.y().unwrap().to_vec())
}

pub fn sec1_bytes(key: &VerifyingKey) -> Box<[u8]> {
    key.to_sec1_bytes()
}

pub fn generic_public_key_sec1(key: &PublicKey) -> Box<[u8]> {
    key.to_sec1_bytes()
}

struct Unrelated;
impl Unrelated {
    fn to_bytes(&self) {}
    fn to_der(&self) {}
    fn raw_secret_bytes(&self) {}
}
fn no_key_export(value: &Unrelated) {
    let _ = value.to_sec1_point(false);
    value.to_bytes();
    value.to_der();
    value.raw_secret_bytes();
}

fn encode_material(key: &SigningKey, sig: &Signature, agreed: &p256::ecdh::SharedSecret) {
    let _ = key.to_bytes();
    let _ = sig.to_der();
    let _ = agreed.raw_secret_bytes();
}
