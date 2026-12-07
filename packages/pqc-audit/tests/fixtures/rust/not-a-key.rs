// Not a modeled key: a local type, a trait parameter, and a symmetric call.
use wasefire::crypto::hash;

pub struct Ticket(u32);

impl Ticket {
    fn go(&self) {
        let _ = self.sign();
    }
}

pub fn through_trait<K: EcSecretKey>(key: &K, message: &[u8]) {
    let _ = key.sign(message);
}

pub fn digest(message: &[u8]) {
    let _ = hash::sha256(message);
}
