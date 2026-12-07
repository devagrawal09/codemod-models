use ml_kem::kem::{Decapsulate, Encapsulate, Kem};
use ml_kem::{DecapsulationKey, MlKem1024, MlKem768, Seed};

pub fn exchange() -> (Vec<u8>, Vec<u8>) {
    let (dk, ek) = MlKem768::generate_keypair();
    let (ct, k_send) = ek.encapsulate();
    let k_recv = dk.decapsulate(&ct);
    assert_eq!(k_send, k_recv);
    (ct.to_vec(), k_send.to_vec())
}

pub fn from_seed(seed: Seed) -> DecapsulationKey<MlKem1024> {
    DecapsulationKey::<MlKem1024>::from_seed(seed)
}

pub fn strong<R: rand_core::CryptoRng>(rng: &mut R) -> ml_kem::ml_kem_1024::EncapsulationKey {
    let (_dk, ek) = ml_kem::MlKem1024::generate_keypair_from_rng(rng);
    ek
}

pub fn legacy(rng: &mut rand::rngs::ThreadRng) -> Vec<u8> {
    let (_dk, ek) = ml_kem::MlKem512::generate(rng);
    ek.as_bytes().to_vec()
}
