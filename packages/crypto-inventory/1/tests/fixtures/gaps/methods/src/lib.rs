use ml_kem::MlKem768;
use opaque_ke::Ristretto255;
use rsa::{Oaep, Pkcs1v15Encrypt, RsaPrivateKey, RsaPublicKey};
use sha2::Sha256;

pub fn kem() -> Vec<u8> {
    let (dk, ek) = MlKem768::generate_keypair();
    let (ct, _send) = ek.encapsulate();
    let _recv = dk.decapsulate(&ct);
    ct.to_vec()
}

pub fn seal(key: &RsaPublicKey, data: &[u8]) -> Vec<u8> {
    key.encrypt(&mut rand::thread_rng(), Oaep::new::<Sha256>(), data).unwrap()
}

pub fn open(key: &RsaPrivateKey, data: &[u8]) -> Vec<u8> {
    key.decrypt(Pkcs1v15Encrypt, data).unwrap()
}

pub fn wrap(key: &Ristretto255, data: &[u8]) -> Vec<u8> {
    key.encrypt(data)
}
