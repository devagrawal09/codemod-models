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
