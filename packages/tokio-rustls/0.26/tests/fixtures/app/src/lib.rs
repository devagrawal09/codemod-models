use std::sync::Arc;
use tokio_rustls::TlsConnector;

pub fn connector(config: Arc<tokio_rustls::rustls::ClientConfig>) -> TlsConnector {
    TlsConnector::from(config)
}
