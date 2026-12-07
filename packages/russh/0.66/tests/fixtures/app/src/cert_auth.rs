use russh::client::{Handle, Handler};
use russh::keys::{Certificate, PrivateKey, PublicKey};
use russh::keys::ssh_key::certificate::Builder as CertBuilder;
use std::sync::Arc;

async fn auth<H: Handler>(handle: &mut Handle<H>, key: Arc<PrivateKey>, cert: Certificate) {
    let _ = handle.best_supported_rsa_hash().await;
    let _ = handle.authenticate_openssh_cert("user", key, cert).await;
}

fn issue(ca: &PrivateKey, subject: &PublicKey) {
    let mut builder = CertBuilder::new(vec![0; 16], subject.key_data().clone(), 10, 100).unwrap();
    builder.valid_principal("user").unwrap();
    let _ = builder.sign(ca);
}

struct Local;
impl Local {
    fn sign(self, _: &PrivateKey) {}
}
fn lookalike(local: Local, ca: &PrivateKey) { local.sign(ca); }
