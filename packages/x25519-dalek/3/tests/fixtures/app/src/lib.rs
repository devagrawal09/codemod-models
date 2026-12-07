use x25519_dalek::{EphemeralSecret, PublicKey, StaticSecret};

pub fn ephemeral(peer: [u8; 32]) -> [u8; 32] {
    let secret = EphemeralSecret::random_from_rng(&mut rand::rng());
    let public = PublicKey::from(peer);
    secret.diffie_hellman(&public).to_bytes()
}

pub fn static_key(bytes: [u8; 32]) -> PublicKey {
    let secret = StaticSecret::from(bytes);
    PublicKey::from(&secret)
}

pub fn shared(secret: &StaticSecret, peer: &PublicKey) -> [u8; 32] {
    secret.diffie_hellman(peer).to_bytes()
}

pub fn legacy() -> EphemeralSecret {
    EphemeralSecret::new(rand_core::OsRng)
}

pub fn raw(k: [u8; 32], u: [u8; 32]) -> [u8; 32] {
    x25519_dalek::x25519(k, u)
}
