// OpenSK src/env/crypto/ecdh.rs: Shared::new is the agreement, and the curve is on the wrapper.
use wasefire::crypto::ecdh::{P256, Private, Public, Shared};

pub(crate) struct SecretKey(Private<P256>);
pub(crate) struct PublicKey(Public<P256>);
pub(crate) struct SharedSecret(Shared<P256>);

impl ecdh::SecretKey for SecretKey {
    fn random(_rng: &mut impl Rng) -> Self {
        SecretKey(Private::generate().unwrap())
    }

    fn public_key(&self) -> Self::PublicKey {
        PublicKey(self.0.public().unwrap())
    }

    fn diffie_hellman(&self, public: &Self::PublicKey) -> Option<Self::SharedSecret> {
        Shared::new(&self.0, &public.0).ok().map(SharedSecret)
    }
}

impl ecdh::SharedSecret for SharedSecret {
    fn raw_secret_bytes(&self, secret: &mut [u8; 32]) {
        self.0.export(secret).unwrap();
    }
}
