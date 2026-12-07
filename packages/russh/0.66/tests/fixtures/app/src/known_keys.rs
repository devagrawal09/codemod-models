use russh::keys::*;

pub fn canonical_public_key(input: &str) -> String {
    let key: PublicKey = PublicKey::from_openssh(input).unwrap();
    key.to_openssh().unwrap()
}

pub fn raw_reexport(key: &russh::keys::ssh_key::PublicKey) -> Vec<u8> {
    key.to_bytes().unwrap()
}

pub fn private_public_half(key: &PrivateKey) -> String {
    use russh::keys::PublicKeyBase64;
    key.public_key_base64()
}

struct Unrelated;
fn no_key_export(value: &Unrelated) {
    let _ = value.to_openssh();
    let _ = value.public_key_base64();
}

pub fn serialized_key(key: &PublicKey) -> (Vec<u8>, String) {
    use russh::keys::PublicKeyBase64;
    (key.public_key_bytes(), key.public_key_base64())
}
