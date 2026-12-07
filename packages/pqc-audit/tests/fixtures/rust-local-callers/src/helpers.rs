use p384::ecdsa::VerifyingKey;

pub fn issue() {
    rcgen::generate_simple_self_signed(vec![]);
    rcgen::KeyPair::generate();
    x509_parser::parse_x509_certificate(b"");
}

pub struct Helper;

impl Helper {
    pub fn verify(&self, key: VerifyingKey) {
        key
            .verify(b"", todo!());
    }

    pub fn sign(&self) {}
}

pub fn deferred() {
    let _unused = || rcgen::KeyPair::generate();
}

pub fn read_algorithm() {
    use std::str::FromStr;
    let _ = jsonwebtoken::Algorithm::from_str("RS256");
}

pub fn build_message() {
    let _ = lettre::message::SinglePart::builder();
}

pub fn build_client() {
    let _ = openidconnect::core::CoreClient::from_provider_metadata(todo!(), todo!(), None);
}

pub fn read_key() {
    use rsa::pkcs8::DecodePublicKey;
    let _ = rsa::PublicKey::from_public_key_pem("");
}

pub fn build_tls() {
    let _ = rustls::ClientConfig::builder();
}
