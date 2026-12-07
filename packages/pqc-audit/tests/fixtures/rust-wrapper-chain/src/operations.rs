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
