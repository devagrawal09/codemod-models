fn ring(n: u8) -> u8 {
    n
}

pub fn use_local() -> u8 {
    ring(1)
}

mod crate_path {
    pub fn use_crate(seed: &[u8; 32]) {
        let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(seed);
    }
}
