// The curve lives on a let, a parameter, a return type, or a named field. Not on the call.
use wasefire::crypto::ecdsa::{P256, P384, Private};

pub struct Holder {
    key: Private<P384>,
}

impl Holder {
    fn sign_field(&self, message: &[u8]) {
        self.key.sign(message, &mut [0; 48], &mut [0; 48]).unwrap();
    }
}

pub fn from_let() {
    let key: Private<P256> = load();
    key.sign(b"m", &mut [0; 32], &mut [0; 32]).unwrap();
}

pub fn from_param(key: &Private<P256>, message: &[u8]) {
    key.sign(message, &mut [0; 32], &mut [0; 32]).unwrap();
}

pub fn from_return() -> Private<P256> {
    Private::generate().unwrap()
}

pub fn from_hop() {
    let key = from_return();
    key.sign(b"hop", &mut [0; 32], &mut [0; 32]).unwrap();
}

pub fn no_curve() {
    Private::generate().unwrap();
}
