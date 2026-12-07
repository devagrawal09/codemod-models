pub fn signing_key() -> rcgen::KeyPair {
    rcgen::KeyPair::generate().unwrap()
}

pub trait Rotation {
    fn rotate(&mut self);
}

pub struct Software;

impl Rotation for Software {
    fn rotate(&mut self) {
        let _key = rcgen::KeyPair::generate();
    }
}

use wasefire::crypto::ecdh::Private;
use wasefire::crypto::ecdh::P256;
pub struct Holder(Private<P256>);

struct NonKey;
impl NonKey { fn public(&self) {} }

impl Holder {
    pub fn public_key(&self) {
        let _marker = "🙂"; NonKey.public(); self.0.public();
    }
}

pub fn read_certificate() -> Result<x509_cert::Certificate, ()> {
    use x509_cert::der::Decode;
    x509_cert::Certificate::from_der(b"").map_err(|_| ())
}

pub fn hash_certificate(cert: &x509_cert::Certificate) -> String {
    use x509_cert::der::Encode;
    let der = cert.to_der().unwrap();
    let hash = aws_lc_rs::digest::digest(&aws_lc_rs::digest::SHA256, &der);
    hex::encode(hash.as_ref())
}
