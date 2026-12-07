use ldap3::LdapConnSettings;
use rustls::ServerConfig as Config;
use tokio_rustls::TlsAcceptor;

pub async fn trust_policy(verifier: ()) {
    let _ = Config::builder()
        .with_client_cert_verifier(verifier)
        .with_single_cert(vec![], todo!());
    let _ = tokio_rustls::rustls::ServerConfig::builder().with_no_client_auth();
    let _ = LdapConnSettings::new()
        .set_conn_timeout(std::time::Duration::from_secs(1))
        .set_no_tls_verify(false);
}

struct Other;
impl Other {
    fn with_client_cert_verifier(&self, _: ()) {}
    fn set_no_tls_verify(&self, _: bool) {}
}

fn forget(_: impl Sized) -> Other { Other }

pub fn not_tls() {
    Other.with_client_cert_verifier(());
    forget(LdapConnSettings::new()).set_no_tls_verify(false);
}

pub async fn same_file() { trust_policy(()).await; }

mod fallible_builders {
    use anyhow::Context as _;
    use openssl::ssl::{SslAcceptor, SslConnector, SslContext, SslMethod};

    pub fn policy() -> anyhow::Result<()> {
        let mut connector = SslConnector::builder(SslMethod::tls()).context("connector")?;
        connector.set_cipher_list("DEFAULT")?;
        let mut acceptor = SslAcceptor::mozilla_intermediate_v5(SslMethod::tls())
            .with_context(|| "acceptor")?;
        acceptor.set_groups_list("X25519")?;
        SslContext::builder(SslMethod::tls()).context("context")?
            .set_ciphersuites("TLS_AES_128_GCM_SHA256")?;
        Ok(())
    }

    struct Other;
    impl Other {
        fn context(self, _: &str) -> Self { self }
        fn set_cipher_list(&self, _: &str) {}
    }
    fn other() {
        Other.context("not anyhow").set_cipher_list("not TLS");
    }
}
