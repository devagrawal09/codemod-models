use webauthn_rs::prelude::*;
use x509_parser::prelude::*;

pub fn build(origin: &Url) -> Webauthn {
    WebauthnBuilder::new("example.com", origin).unwrap().build().unwrap()
}

pub fn cert(der: &[u8]) -> bool {
    parse_x509_certificate(der).is_ok()
}
