use std::borrow::Cow;
use std::sync::Arc;

use russh::keys::{Algorithm, EcdsaCurve, PrivateKey, PrivateKeyWithHashAlg};
use russh::{client, kex, Preferred};

pub fn host_key() -> PrivateKey {
    PrivateKey::random(&mut rand::rng(), Algorithm::Ed25519).unwrap()
}

pub fn ecdsa_key() -> PrivateKey {
    PrivateKey::random(&mut rand::rng(), Algorithm::Ecdsa { curve: EcdsaCurve::NistP384 }).unwrap()
}

pub fn pq_key() -> PrivateKey {
    PrivateKey::random(&mut rand::rng(), Algorithm::MlDsa44Ed25519).unwrap()
}

pub fn rsa_key() -> PrivateKey {
    PrivateKey::random(&mut rand::rng(), Algorithm::Rsa { hash: None }).unwrap()
}

pub fn user_key(path: &str) -> PrivateKeyWithHashAlg {
    let key = russh::keys::load_secret_key(path, None).unwrap();
    PrivateKeyWithHashAlg::new(Arc::new(key), None)
}

pub fn default_config() -> client::Config {
    client::Config::default()
}

pub fn classic_config() -> client::Config {
    let preferred = Preferred { kex: Cow::Borrowed(&[kex::CURVE25519, kex::ECDH_SHA2_NISTP256]), ..Preferred::default() };
    client::Config { preferred, ..Default::default() }
}

pub fn gex() -> client::GexParams {
    client::GexParams::new(2048, 4096, 8192).unwrap()
}

pub struct Ticket;

impl Ticket {
    pub fn verify(&self, _data: &[u8]) -> bool {
        true
    }
}

pub fn check(ticket: &Ticket, data: &[u8]) -> bool {
    ticket.verify(data)
}
