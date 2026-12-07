use ed25519_dalek::{Keypair, PublicKey, Signer, Verifier};

pub fn legacy(pair: &Keypair, public: &PublicKey, msg: &[u8]) -> bool {
    let sig = pair.sign(msg);
    public.verify(msg, &sig).is_ok()
}
