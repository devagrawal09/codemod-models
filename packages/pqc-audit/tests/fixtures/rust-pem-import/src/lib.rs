use rustls::pki_types::{pem::PemObject, CertificateDer, PrivateKeyDer as TlsKey};

fn load_key(pem: &[u8]) -> Result<TlsKey<'static>, rustls::pki_types::pem::Error> {
    TlsKey::from_pem_slice(pem)
}

fn init(pem: &[u8]) {
    let _ = load_key(pem);
}

fn import_direct(pem: &[u8]) {
    let _ = rustls::pki_types::PrivateKeyDer::from_pem_slice(pem);
}

fn load_certificate(pem: &[u8]) {
    let _ = CertificateDer::from_pem_slice(pem);
}

mod local {
    struct PrivateKeyDer;

    impl PrivateKeyDer {
        fn from_pem_slice(_: &[u8]) -> Self { Self }
    }

    pub fn load_key(pem: &[u8]) {
        let _ = PrivateKeyDer::from_pem_slice(pem);
    }
}

fn init_local(pem: &[u8]) {
    local::load_key(pem);
}
