use std::sync::Arc;
use tokio_rustls::TlsConnector;

pub fn connector(config: Arc<tokio_rustls::rustls::ClientConfig>) -> TlsConnector {
    TlsConnector::from(config)
}

pub fn config(roots: tokio_rustls::rustls::RootCertStore) -> tokio_rustls::rustls::ClientConfig {
    tokio_rustls::rustls::ClientConfig::builder()
        .with_root_certificates(roots)
        .with_no_client_auth()
}
