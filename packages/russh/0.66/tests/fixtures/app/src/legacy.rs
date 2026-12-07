use russh_keys::key::{KeyPair, SignatureHash};

pub fn ed() -> KeyPair {
    KeyPair::generate_ed25519().unwrap()
}

pub fn rsa() -> KeyPair {
    KeyPair::generate_rsa(3072, SignatureHash::SHA2_256).unwrap()
}

pub fn sign(key: &KeyPair, data: &[u8]) -> Vec<u8> {
    key.sign_detached(data).unwrap().as_ref().to_vec()
}

pub fn load(secret: &str) -> KeyPair {
    russh_keys::decode_secret_key(secret, None).unwrap()
}
