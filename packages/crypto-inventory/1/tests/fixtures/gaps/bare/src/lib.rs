use russh::keys::decode_secret_key;
use x509_parser::pem::parse_x509_pem;

pub fn open(secret: &str) -> russh::keys::PrivateKey {
    decode_secret_key(secret, None).unwrap()
}

pub fn pem(bytes: &[u8]) -> usize {
    let (_, pem) = parse_x509_pem(bytes).unwrap();
    pem.contents.len()
}
