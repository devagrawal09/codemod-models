use reqwest::{Client as Http, Identity};
fn use_tls(pem: &[u8]) -> reqwest::Result<()> {
    let id = Identity::from_pem(pem)?;
    let mut builder = Http::builder().pool_max_idle_per_host(5).https_only(true);
    builder = builder.danger_accept_invalid_certs(false);
    let _client = builder.identity(id).use_rustls_tls().build()?;
    let _other = Http::builder().tls_danger_accept_invalid_certs(false).tls_backend_rustls().build()?;
    Ok(())
}
struct Local;
impl Local { fn identity(self, _id: ()) -> Self { self } }
fn unrelated() { let _ = Local.identity(()); }
