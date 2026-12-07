// OpenSK src/env/crypto/ecdsa.rs: the curve is on the wrapper, not on the call.
use wasefire::crypto::ecdsa::{P256, Private, Public};

pub(crate) struct SecretKey(Private<P256>);
pub(crate) struct PublicKey(Public<P256>);

impl EcSecretKey for SecretKey {
    fn random(_rng: &mut impl Rng) -> Result<Self, Error> {
        Private::generate().map(SecretKey).map_err(|_| Error)
    }

    fn public_key(&self) -> Self::PublicKey {
        PublicKey(self.0.public().unwrap())
    }

    fn sign(&self, message: &[u8]) -> Result<Self::Signature, Error> {
        let mut signature = Signature { r: [0; 32], s: [0; 32] };
        self.0
            .sign(message, &mut signature.r, &mut signature.s)
            .map_err(|_| Error)?;
        Ok(signature)
    }

    fn export(&self) -> Vec<u8> {
        self.0.export().unwrap().into_vec()
    }

    fn import(bytes: &[u8]) -> Option<Self> {
        Some(SecretKey(Private::import(bytes).ok()?))
    }
}

impl EcPublicKey for PublicKey {
    fn to_coordinates(&self, x: &mut [u8; 32], y: &mut [u8; 32]) {
        self.0.export(x, y).unwrap();
    }
}
