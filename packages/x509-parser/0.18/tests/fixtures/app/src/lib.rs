use x509_parser::certificate::X509Certificate;
use x509_parser::pem::parse_x509_pem;
use x509_parser::prelude::FromDer;

pub fn parse(der: &[u8]) -> u32 {
    let (_, cert) = x509_parser::parse_x509_certificate(der).unwrap();
    cert.version().0
}

pub fn from_der(der: &[u8]) -> bool {
    X509Certificate::from_der(der).is_ok()
}

pub fn from_pem(pem: &[u8]) -> usize {
    let (_, pem) = parse_x509_pem(pem).unwrap();
    pem.contents.len()
}

pub fn check(cert: &X509Certificate, issuer: &X509Certificate) -> bool {
    cert.verify_signature(Some(issuer.public_key())).is_ok()
}

pub fn expired(cert: &X509Certificate) -> bool {
    !cert.validity().is_valid()
}
