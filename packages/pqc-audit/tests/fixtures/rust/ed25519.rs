// OpenSK src/env/crypto/ed25519.rs: the module is Ed25519. No curve parameter.
use wasefire::crypto::ed25519::{Private, Public};

pub(crate) struct SecretKey(Private);
pub(crate) struct PublicKey(Public);

impl EdSecretKey for SecretKey {
    fn random(_rng: &mut impl Rng) -> Result<Self, Error> {
        Private::generate().map(SecretKey).map_err(|_| Error)
    }

    fn public_key(&self) -> Self::PublicKey {
        PublicKey(self.0.public().unwrap())
    }

    fn sign(&self, message: &[u8]) -> Result<Self::Signature, Error> {
        self.0.sign(message, &mut [0; 32], &mut [0; 32]).map_err(|_| Error)
    }

    fn export(&self) -> Vec<u8> {
        self.0.export().unwrap().into_vec()
    }
}

impl EdPublicKey for PublicKey {
    fn to_slice(&self, x: &mut [u8; 32]) {
        self.0.export(x).unwrap();
    }
}
