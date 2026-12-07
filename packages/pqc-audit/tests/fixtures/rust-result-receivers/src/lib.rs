pub fn issue() {
    let issued = rcgen::generate_simple_self_signed(vec![]).unwrap();
    let _ = issued.signing_key.serialize_pem();
    let _ = issued.signing_key.serialize_der();
}

pub fn serialize(input: &str) {
    let Ok(key) = russh::keys::PublicKey::from_openssh(input) else { return };
    let _ = key.to_openssh();
    if let Ok(mut key) = russh::keys::PublicKey::from_openssh(input) {
        let _ = key.to_openssh();
    }
    match russh::keys::PublicKey::from_openssh(input) {
        Ok(key) => { let _ = key.to_openssh(); }
        Err(_) => {}
    }
    let key = match russh::keys::PublicKey::from_openssh(input) {
        Ok(parsed) => parsed,
        Err(_) => { return; }
    };
    let _ = key.to_openssh();
}

mod lookalike {
    mod rcgen {
        struct KeyPair;
        impl KeyPair { fn serialize_pem(&self) {} }
        struct CertifiedKey<K> { signing_key: K }
        fn generate_simple_self_signed(_: Vec<String>) -> Result<CertifiedKey<KeyPair>, ()> {
            Ok(CertifiedKey { signing_key: KeyPair })
        }
        fn issue() {
            let issued = generate_simple_self_signed(vec![]).unwrap();
            issued.signing_key.serialize_pem();
        }
    }

    struct PublicKey;
    impl PublicKey {
        fn from_openssh(_: &str) -> Result<Self, ()> { Ok(Self) }
        fn to_openssh(&self) {}
    }
    fn serialize(input: &str) {
        let Ok(key) = PublicKey::from_openssh(input) else { return };
        key.to_openssh();
    }
    fn shadow(input: &str) {
        let Ok(key) = russh::keys::PublicKey::from_openssh(input) else { return };
        let key = PublicKey;
        key.to_openssh();
    }
}
