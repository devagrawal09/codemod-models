pub fn public_api() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

fn tested() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

#[cfg(test)]
mod checks {
    #[test]
    fn exercise() { super::tested(); super::public_api(); }

    pub fn fixture() {
        let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
    }
}

mod hidden {
    pub fn not_public_api() {
        let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
    }
}

pub(crate) fn crate_only() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

fn orphan() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

#[cfg(test)]
pub mod public_test_helpers {
    pub fn gated() {
        let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
    }
}

fn cfg_lookalike() {
    #[cfg(not(test))]
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

pub fn mixed() {
    #[cfg(test)]
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

pub fn gated_caller() {
    #[cfg(test)]
    test_edge();
    #[cfg(test)]
    dual_edge();
    production_hop();
}

fn production_hop() { dual_edge(); }

fn test_edge() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

fn dual_edge() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}
