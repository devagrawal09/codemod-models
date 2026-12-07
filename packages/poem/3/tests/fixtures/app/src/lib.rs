use poem::listener::RustlsCertificate as TlsIdentity;
fn server(certs: Vec<u8>, secret: Vec<u8>) {
    let _ = TlsIdentity::new().cert(certs).key(secret);
}
struct Local;
impl Local { fn cert(self, _: Vec<u8>) -> Self { self } }
fn unrelated() { let _ = Local.cert(vec![]); }
