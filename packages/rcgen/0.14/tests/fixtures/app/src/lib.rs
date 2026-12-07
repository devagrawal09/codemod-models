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

pub fn generated_key_encodings() -> Result<(), rcgen::Error> {
    let issued = generate_simple_self_signed(vec!["example.com".to_string()])?;
    let _cert = issued.cert.pem();
    let _private_pem = issued.signing_key.serialize_pem();
    let _private_der = issued.signing_key.serialize_der();
    let _private_der_ref = issued.signing_key.serialized_der();
    let _public_pem = issued.signing_key.public_key_pem();
    let _public_raw = issued.signing_key.public_key_raw();
    Ok(())
}

pub fn export_spki(spki: &rcgen::SubjectPublicKeyInfo) -> Vec<u8> {
    use rcgen::PublicKeyData;
    spki.subject_public_key_info()
}

pub struct NotKeyPair;
impl NotKeyPair {
    fn serialize_pem(&self) -> String { String::new() }
}
pub struct LocalCertificate { signing_key: NotKeyPair }

pub fn not_a_key(issued: LocalCertificate) -> String {
    issued.signing_key.serialize_pem()
}

pub trait CustomEncoding { fn serialize_pem(&self) -> String; }
pub fn custom_signer<S: rcgen::SigningKey + CustomEncoding>(issued: rcgen::CertifiedKey<S>) -> String {
    issued.signing_key.serialize_pem()
}

pub fn read_documents(pem: &str, spki: &[u8], key: KeyPair) -> Result<(), rcgen::Error> {
    let _public_key = rcgen::SubjectPublicKeyInfo::from_der(spki)?;
    let _ca_issuer = rcgen::Issuer::from_ca_cert_pem(pem, key)?;
    let _verified_request = rcgen::CertificateSigningRequestParams::from_pem(pem)?;
    Ok(())
}
