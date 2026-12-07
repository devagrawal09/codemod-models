use rustls::client::danger::ServerCertVerifier;
use rustls::crypto::aws_lc_rs::kx_group::X25519MLKEM768;
use rustls::{ClientConfig, RootCertStore};
use std::sync::Arc;

pub fn config(roots: RootCertStore) -> Arc<ClientConfig> {
    let config = ClientConfig::builder()
        .with_root_certificates(roots)
        .with_no_client_auth();
    Arc::new(config)
}

pub fn pq_only_hybrid() -> rustls::crypto::CryptoProvider {
    let provider = rustls::crypto::CryptoProvider { kx_groups: vec![X25519MLKEM768], ..rustls::crypto::aws_lc_rs::default_provider() };
    provider
}

pub fn insecure(verifier: Arc<dyn ServerCertVerifier>) -> ClientConfig {
    ClientConfig::builder()
        .dangerous()
        .with_custom_certificate_verifier(verifier)
        .with_no_client_auth()
}

pub fn server_resolver(
    resolver: Arc<dyn rustls::server::ResolvesServerCert>,
) -> rustls::ServerConfig {
    rustls::ServerConfig::builder()
        .with_no_client_auth()
        .with_cert_resolver(resolver)
}

pub fn client_resolver(
    roots: RootCertStore,
    resolver: Arc<dyn rustls::client::ResolvesClientCert>,
) -> ClientConfig {
    ClientConfig::builder()
        .with_root_certificates(roots)
        .with_client_cert_resolver(resolver)
}

pub fn plumbing(bytes: Vec<u8>) {
    use rustls::client::danger::ServerCertVerified as Verified;
    use rustls::crypto::aws_lc_rs::default_provider as provider;
    use rustls::pki_types::{PrivateKeyDer, PrivatePkcs8KeyDer as Pkcs8};
    let _ = ClientConfig::builder_with_provider(Arc::new(provider()));
    let _ = Verified::assertion();
    let _ = Pkcs8::from(bytes);
    let _ = PrivateKeyDer::from_pem_slice(b"key");
    let _ = rustls::crypto::ring::default_provider().install_default();
}

fn pem_and_signing_key(key: &rustls::pki_types::PrivateKeyDer<'_>) {
    use rustls::pki_types::{pem::PemObject, CertificateDer as ExternalCert};
    use rustls::crypto::aws_lc_rs::sign::any_supported_type as external_load;
    let _ = ExternalCert::pem_slice_iter(b"sample");
    let _ = rustls::pki_types::CertificateDer::pem_reader_iter(&b"sample"[..]);
    let _ = external_load(key);
    struct CertificateDer;
    impl CertificateDer {
        fn pem_slice_iter(_: &[u8]) {}
        fn pem_reader_iter(_: &[u8]) {}
    }
    fn any_supported_type(_: &rustls::pki_types::PrivateKeyDer<'_>) {}
    CertificateDer::pem_slice_iter(b"sample");
    CertificateDer::pem_reader_iter(b"sample");
    any_supported_type(key);
}
