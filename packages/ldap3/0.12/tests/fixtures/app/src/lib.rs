use ldap3::{LdapConn, LdapConnAsync as Connection, LdapConnSettings as Settings};
use std::{sync::Arc, time::Duration};

async fn tls_from_settings(config: Arc<rustls::ClientConfig>) -> ldap3::Result<()> {
    let settings = Settings::new()
        .set_starttls(true)
        .set_conn_timeout(Duration::from_secs(1))
        .set_config(config)
        .set_no_tls_verify(false);
    let _ = Connection::with_settings(settings, "ldap://example.test").await?;
    Ok(())
}

fn native_connector(connector: native_tls::TlsConnector, url: &url::Url) -> ldap3::Result<()> {
    let settings = Settings::new().set_connector(connector);
    let _ = LdapConn::from_url_with_settings(settings, url)?;
    Ok(())
}

struct Unrelated;
impl Unrelated {
    fn set_config(self, _: ()) -> Self { self }
}
fn unrelated() { Unrelated.set_config(()); }
