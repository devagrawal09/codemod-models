use rcgen::{generate_simple_self_signed, CertificateParams, KeyPair, RsaKeySize, PKCS_ED25519, PKCS_RSA_SHA256};

pub fn default_key() -> KeyPair {
    KeyPair::generate().unwrap()
}

pub fn ed_key() -> KeyPair {
    KeyPair::generate_for(&PKCS_ED25519).unwrap()
}

pub fn ecdsa_key() -> KeyPair {
    KeyPair::generate_for(&rcgen::PKCS_ECDSA_P256_SHA256).unwrap()
}

pub fn rsa_key() -> KeyPair {
    KeyPair::generate_rsa_for(&PKCS_RSA_SHA256, RsaKeySize::_4096).unwrap()
}

pub fn simple() -> String {
    let issued = rcgen::generate_simple_self_signed(vec!["localhost".to_string()]).unwrap();
    issued.cert.pem()
}

pub fn simple_bare() -> String {
    generate_simple_self_signed(vec!["localhost".to_string()]).unwrap().cert.pem()
}

pub fn cert(key: &KeyPair) -> String {
    let params = CertificateParams::new(vec!["a.example".to_string()]).unwrap();
    params.self_signed(key).unwrap().pem()
}

pub fn name() -> rcgen::DistinguishedName {
    rcgen::DistinguishedName::new()
}
