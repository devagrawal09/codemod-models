use rsa::pkcs1v15::{SigningKey, VerifyingKey};
use rsa::pkcs8::DecodePrivateKey;
use rsa::pss::BlindedSigningKey;
use rsa::sha2::{Digest, Sha256};
use rsa::signature::{RandomizedSigner, Verifier};
use rsa::{Oaep, Pkcs1v15Encrypt, Pkcs1v15Sign, RsaPrivateKey, RsaPublicKey};

pub fn keygen() -> RsaPrivateKey {
    let mut rng = rand::thread_rng();
    RsaPrivateKey::new(&mut rng, 2048).unwrap()
}

pub fn keygen_sized(bits: usize) -> RsaPrivateKey {
    RsaPrivateKey::new(&mut rand::thread_rng(), bits).unwrap()
}

pub fn load(pem: &str) -> RsaPrivateKey {
    RsaPrivateKey::from_pkcs8_pem(pem).unwrap()
}

pub fn sign_digest(key: &RsaPrivateKey, data: &[u8]) -> Vec<u8> {
    let digest = Sha256::digest(data);
    key.sign(Pkcs1v15Sign::new::<Sha256>(), &digest).unwrap()
}

pub fn verify_digest(key: &RsaPublicKey, digest: &[u8], sig: &[u8]) -> bool {
    key.verify(Pkcs1v15Sign::new::<Sha256>(), digest, sig).is_ok()
}

pub fn encrypt(key: &RsaPublicKey, data: &[u8]) -> Vec<u8> {
    let mut rng = rand::thread_rng();
    key.encrypt(&mut rng, Oaep::new::<Sha256>(), data).unwrap()
}

pub fn decrypt(key: &RsaPrivateKey, data: &[u8]) -> Vec<u8> {
    key.decrypt(Pkcs1v15Encrypt, data).unwrap()
}

pub fn signer(key: RsaPrivateKey, data: &[u8]) -> Vec<u8> {
    let signing_key = SigningKey::<Sha256>::new(key);
    let mut rng = rand::thread_rng();
    signing_key.sign_with_rng(&mut rng, data).to_vec()
}

pub fn checker(key: RsaPublicKey, data: &[u8], sig: &rsa::pkcs1v15::Signature) -> bool {
    let verifying_key = VerifyingKey::<Sha256>::new(key);
    verifying_key.verify(data, sig).is_ok()
}

pub fn pss_key() -> BlindedSigningKey<Sha256> {
    let mut rng = rand::thread_rng();
    BlindedSigningKey::<Sha256>::random(&mut rng, 3072).unwrap()
}

pub struct Ballot;

impl Ballot {
    pub fn verify(&self, _data: &[u8]) -> bool {
        true
    }
}

pub fn count(ballot: &Ballot, data: &[u8]) -> bool {
    ballot.verify(data)
}
