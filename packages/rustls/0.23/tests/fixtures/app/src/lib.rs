use rustls::{ClientConfig, RootCertStore};
use std::sync::Arc;

pub fn config(roots: RootCertStore) -> Arc<ClientConfig> {
    let config = ClientConfig::builder()
        .with_root_certificates(roots)
        .with_no_client_auth();
    Arc::new(config)
}
