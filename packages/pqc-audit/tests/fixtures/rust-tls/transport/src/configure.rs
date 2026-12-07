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
