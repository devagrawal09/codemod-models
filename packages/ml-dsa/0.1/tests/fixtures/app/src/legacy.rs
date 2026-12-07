use ml_dsa::{KeyGen, MlDsa44};

pub fn legacy(rng: &mut rand::rngs::ThreadRng) -> ml_dsa::KeyPair<MlDsa44> {
    MlDsa44::key_gen(rng)
}
