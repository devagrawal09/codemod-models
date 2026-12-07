use rustls::pki_types::{pem::PemObject, CertificateDer as Certificate, PrivateKeyDer};
use tonic::transport::{Certificate as TrustPem, ClientTlsConfig as Policy, Endpoint as Rpc};

fn unpack_chain(bytes: &[u8]) -> Result<Vec<Certificate<'static>>, rustls::pki_types::pem::Error> {
    Certificate::pem_slice_iter(bytes).collect()
}

fn pem_boundary(input: &[u8]) {
    let _ = unpack_chain(input);
    let _ = PrivateKeyDer::from_pem_slice(input);
}

fn tls_roots(policy: Policy) -> Policy {
    policy.with_webpki_roots()
}

fn configure_rpc(uri: String, pem: &str) -> Result<Rpc, tonic::transport::Error> {
    let ep = Rpc::from_shared(uri)
        .map_err(|e| e)?
        .timeout(std::time::Duration::from_secs(1))
        .max_frame_size(16_384);
    let policy = tls_roots(Policy::new()).ca_certificate(TrustPem::from_pem(pem));
    ep.tls_config(policy)
}

fn adapt_quic(config: rustls::ServerConfig) -> quinn::ServerConfig {
    let inner = quinn::crypto::rustls::QuicServerConfig::try_from(config).unwrap();
    quinn::ServerConfig::with_crypto(std::sync::Arc::new(inner))
}

fn make_quic(config: rustls::ServerConfig) -> quinn::ServerConfig {
    adapt_quic(config)
}

fn web() -> wtransport::ClientConfig {
    wtransport::ClientConfig::builder()
        .with_bind_default()
        .with_native_certs()
        .build()
}

mod lookalikes {
    struct Endpoint;
    impl Endpoint {
        fn tls_config(self, _: ()) {}
    }
    struct Certificate;
    impl Certificate {
        fn pem_slice_iter(_: &[u8]) {}
    }
    struct ClientConfig;
    impl ClientConfig {
        fn builder() -> Self { Self }
        fn with_bind_default(self) -> Self { self }
        fn with_native_certs(self) {}
    }
    pub fn unrelated() {
        Endpoint.tls_config(());
        Certificate::pem_slice_iter(b"local");
        ClientConfig::builder().with_bind_default().with_native_certs();
    }
}
