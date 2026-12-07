use rcgen::KeyPair;
use rustls::pki_types::ServerName;
use wasefire::error::Space;

// TryFrom on an error space or a hostname is not a key import. TryFrom on a key type is.
pub fn conversions(code: u16, host: &str, pem: &str) {
    let _space = Space::try_from(code);
    let _named = wasefire::error::Space::try_from(code);
    let _host = ServerName::try_from(host);
    let _key = KeyPair::try_from(pem);
}
