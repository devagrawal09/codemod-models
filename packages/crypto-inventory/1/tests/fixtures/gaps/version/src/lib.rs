use rcgen::KeyPair;

pub fn key() -> KeyPair {
    KeyPair::generate().unwrap()
}
