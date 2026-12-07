use ring::signature::Ed25519KeyPair;

#[test]
fn standalone() {
    Ed25519KeyPair::generate_pkcs8(&ring::rand::SystemRandom::new()).unwrap();
}

#[cfg(test)]
mod fixtures {
    fn helper() {
        ring::signature::Ed25519KeyPair::generate_pkcs8(&ring::rand::SystemRandom::new()).unwrap();
    }
}

pub fn production() {
    Ed25519KeyPair::generate_pkcs8(&ring::rand::SystemRandom::new()).unwrap();
}
