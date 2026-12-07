use rsa::sha2::Sha256;
use rsa::{Generate, PrivateKey};

pub fn default_key() -> PrivateKey {
    PrivateKey::generate()
}

pub fn pss_sign(key: &PrivateKey, msg: &[u8]) -> Vec<u8> {
    key.pss_sign::<Sha256>(msg).unwrap()
}

pub fn pkcs1_key() -> rsa::pkcs1v15::SigningKey<Sha256> {
    rsa::pkcs1v15::SigningKey::generate()
}
