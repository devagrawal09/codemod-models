use russh::keys::decode_secret_key;

pub fn open(secret: &str) -> russh::keys::PrivateKey {
    decode_secret_key(secret, None).unwrap()
}
