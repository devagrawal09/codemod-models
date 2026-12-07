use native_tls::{Certificate, Protocol, TlsConnector};

pub fn connector() -> TlsConnector {
    TlsConnector::new().unwrap()
}

pub fn insecure(ca: &[u8]) -> TlsConnector {
    let mut builder = TlsConnector::builder();
    builder.danger_accept_invalid_certs(true);
    builder.min_protocol_version(Some(Protocol::Tlsv10));
    builder.add_root_certificate(Certificate::from_pem(ca).unwrap());
    builder.build().unwrap()
}
