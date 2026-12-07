use rcgen::KeyPair;
use rustls::pki_types::DnsName;
use wasefire::error::Status;

// A type imported from a modeled crate, not a key. TryFrom is an error conversion.
pub fn convert_status(code: u16) -> Result<Status, ()> {
    Status::try_from(code)
}

// A hostname parser. The type is not a key the model names.
pub fn convert_host(name: &str) -> Result<DnsName<'_>, ()> {
    DnsName::try_from(name)
}

// The same shape on a modeled key type stays a key-import.
pub fn import_pem(pem: &str) -> Result<KeyPair, rcgen::Error> {
    KeyPair::from_pem(pem)
}
