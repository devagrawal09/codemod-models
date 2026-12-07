mod operations;
use operations::signing_key as generate;

fn relay() -> rcgen::KeyPair {
    let key = generate();
    key
}

pub fn make() -> rcgen::KeyPair {
    relay()
}

fn discarded() {
    generate();
}

pub fn call_discarded() {
    discarded();
}

pub fn unrelated() {
    let _callback = || relay();
    unrelated_impl::relay();
}

mod unrelated_impl {
    pub fn relay() {}
}

pub fn refresh<K: operations::Rotation>(key: &mut K) {
    key.rotate();
}

pub fn refresh_from<K: operations::Rotation>(key: &mut K) {
    refresh(key);
}

pub fn export(key: &operations::Holder) {
    key.public_key();
}

pub fn call_unrelated() {
    unrelated();
}

fn label() -> Result<String, ()> {
    Ok(operations::hash_certificate(&operations::read_certificate()?))
}

pub fn label_for_display() -> Result<String, ()> {
    label()
}

fn decoded() -> Result<x509_cert::Certificate, ()> {
    operations::read_certificate()
}

pub fn get_certificate() -> Result<x509_cert::Certificate, ()> {
    decoded()
}

fn direct_label() -> Option<std::string::String> {
    use x509_cert::der::Decode;
    Some(operations::hash_certificate(&x509_cert::Certificate::from_der(b"").ok()?))
}

pub fn display_direct_label() -> Option<std::string::String> {
    direct_label()
}

mod local_alias {
    type String = x509_cert::Certificate;
    fn decoded_alias() -> Result<String, ()> {
        super::operations::read_certificate()
    }
    pub fn get_certificate_alias() -> Result<String, ()> {
        decoded_alias()
    }
}
