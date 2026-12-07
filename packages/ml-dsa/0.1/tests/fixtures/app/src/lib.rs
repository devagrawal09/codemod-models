use ml_dsa::signature::{Keypair, Signer, Verifier};
use ml_dsa::{EncodedVerifyingKey, Generate, MlDsa65, MlDsa87, SigningKey, VerifyingKey};

pub fn keygen() -> SigningKey<MlDsa65> {
    SigningKey::<MlDsa65>::generate()
}

pub fn sign(key: &SigningKey<MlDsa65>, msg: &[u8]) -> Vec<u8> {
    key.sign(msg).encode().to_vec()
}

pub fn verify(key: &VerifyingKey<MlDsa87>, msg: &[u8], sig: &ml_dsa::Signature<MlDsa87>) -> bool {
    key.verify(msg, sig).is_ok()
}

pub fn from_seed(seed: &ml_dsa::Seed) -> VerifyingKey<MlDsa87> {
    let key = SigningKey::<MlDsa87>::from_seed(seed);
    key.verifying_key()
}

pub fn decode(bytes: &EncodedVerifyingKey<MlDsa65>) -> VerifyingKey<MlDsa65> {
    VerifyingKey::<MlDsa65>::decode(bytes)
}
