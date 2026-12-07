use rustls::client::{danger::ServerCertVerifier, WebPkiServerVerifier};
use rustls::crypto::CryptoProvider;
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::server::{danger::ClientCertVerifier, WebPkiClientVerifier};
use rustls::{DigitallySignedStruct, RootCertStore};
use std::sync::Arc;

fn builders(roots: Arc<RootCertStore>, provider: Arc<CryptoProvider>) {
    let _ = WebPkiServerVerifier::builder(roots.clone());
    let _ = WebPkiServerVerifier::builder_with_provider(roots.clone(), provider.clone());
    let _ = WebPkiClientVerifier::builder(roots.clone());
    let _ = WebPkiClientVerifier::builder_with_provider(roots, provider);
}

struct VerifyingAdapter {
    verifier: Arc<WebPkiServerVerifier>,
}

impl VerifyingAdapter {
    fn check(&self, cert: &CertificateDer<'_>, name: &ServerName<'_>, now: UnixTime) {
        let _ = self.verifier.verify_server_cert(cert, &[], name, &[], now);
    }
}

fn verify_server(verifier: &WebPkiServerVerifier, cert: &CertificateDer<'_>, name: &ServerName<'_>, now: UnixTime, msg: &[u8], sig: &DigitallySignedStruct) {
    let _ = WebPkiServerVerifier::verify_server_cert(verifier, cert, &[], name, &[], now);
    let _ = verifier.verify_tls12_signature(msg, cert, sig);
    let _ = verifier.verify_tls13_signature(msg, cert, sig);
}

fn verify_client(verifier: &WebPkiClientVerifier, cert: &CertificateDer<'_>, now: UnixTime, msg: &[u8], sig: &DigitallySignedStruct) {
    let _ = verifier.verify_client_cert(cert, &[], now);
    let _ = WebPkiClientVerifier::verify_client_cert(verifier, cert, &[], now);
    let _ = verifier.verify_tls12_signature(msg, cert, sig);
    let _ = verifier.verify_tls13_signature(msg, cert, sig);
}

mod lookalikes {
    use super::{CertificateDer, DigitallySignedStruct, ServerCertVerifier, ServerName, UnixTime};
    use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified};
    use rustls::server::danger::ClientCertVerified;
    use rustls::{Error, SignatureScheme};

    #[derive(Debug)]
    struct WebPkiServerVerifier;

    impl WebPkiServerVerifier {
        fn builder() {}
        fn builder_with_provider() {}
    }

    impl ServerCertVerifier for WebPkiServerVerifier {
        fn verify_server_cert(&self, _: &CertificateDer<'_>, _: &[CertificateDer<'_>], _: &ServerName<'_>, _: &[u8], _: UnixTime) -> Result<ServerCertVerified, Error> {
            Ok(ServerCertVerified::assertion())
        }
        fn verify_tls12_signature(&self, _: &[u8], _: &CertificateDer<'_>, _: &DigitallySignedStruct) -> Result<HandshakeSignatureValid, Error> {
            Ok(HandshakeSignatureValid::assertion())
        }
        fn verify_tls13_signature(&self, _: &[u8], _: &CertificateDer<'_>, _: &DigitallySignedStruct) -> Result<HandshakeSignatureValid, Error> {
            Ok(HandshakeSignatureValid::assertion())
        }
        fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
            vec![]
        }
    }

    struct WebPkiClientVerifier;
    impl WebPkiClientVerifier {
        fn builder() {}
        fn builder_with_provider() {}
        fn verify_client_cert(&self) -> ClientCertVerified {
            ClientCertVerified::assertion()
        }
        fn verify_tls12_signature(&self) -> HandshakeSignatureValid {
            HandshakeSignatureValid::assertion()
        }
        fn verify_tls13_signature(&self) -> HandshakeSignatureValid {
            HandshakeSignatureValid::assertion()
        }
    }

    fn local(cert: &CertificateDer<'_>, name: &ServerName<'_>, now: UnixTime, msg: &[u8], sig: &DigitallySignedStruct) {
        WebPkiServerVerifier::builder();
        WebPkiServerVerifier::builder_with_provider();
        WebPkiClientVerifier::builder();
        WebPkiClientVerifier::builder_with_provider();

        let server = WebPkiServerVerifier;
        let _ = server.verify_server_cert(cert, &[], name, &[], now);
        let _ = WebPkiServerVerifier::verify_server_cert(&server, cert, &[], name, &[], now);
        let _ = server.verify_tls12_signature(msg, cert, sig);
        let _ = server.verify_tls13_signature(msg, cert, sig);

        let client = WebPkiClientVerifier;
        let _ = client.verify_client_cert();
        let _ = WebPkiClientVerifier::verify_client_cert(&client);
        let _ = client.verify_tls12_signature();
        let _ = client.verify_tls13_signature();
    }
}

fn opaque(
    server: &dyn ServerCertVerifier,
    client: &dyn ClientCertVerifier,
    cert: &CertificateDer<'_>,
    name: &ServerName<'_>,
    now: UnixTime,
    msg: &[u8],
    sig: &DigitallySignedStruct,
) {
    let _ = server.verify_server_cert(cert, &[], name, &[], now);
    let _ = server.verify_tls12_signature(msg, cert, sig);
    let _ = server.verify_tls13_signature(msg, cert, sig);
    let _ = client.verify_client_cert(cert, &[], now);
    let _ = client.verify_tls12_signature(msg, cert, sig);
    let _ = client.verify_tls13_signature(msg, cert, sig);
}
