// A function of this repository that shares a crate's name is not that crate.
fn ring() -> &'static [u8] {
    b"local-keyring"
}

pub fn check(public_key: &[u8], msg: &[u8], sig: &[u8]) -> bool {
    let _local = ring();
    let key = ring::signature::UnparsedPublicKey::new(&ring::signature::ED25519, public_key);
    key.verify(msg, sig).is_ok()
}
