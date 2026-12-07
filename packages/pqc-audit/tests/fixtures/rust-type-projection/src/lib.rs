use opaque_ke::{ServerLogin as Login, ServerLoginStartResult};
use p256::ecdsa::VerifyingKey as Key;
use signature::Verifier;
use std::{rc::Rc, sync::Arc as Shared};
use webauthn_rs::prelude::WebauthnBuilder as Builder;

struct Envelope { key: Shared<Box<Rc<Key>>> }
struct Service(Envelope);
impl Service {
    fn check(&self) {
        self.0.key.verify(b"data", sig);
    }
}
fn annotated(key: &Key, optional: Option<Key>, shared: std::sync::Arc<Key>) {
    key.verify(b"data", sig);
    optional.unwrap().verify(b"data", sig);
    shared.verify(b"data", sig);
    Shared::new(key).verify(b"data", sig);
}
fn trait_object(key: Box<dyn Verifier<Sig> + Send>) {
    key.verify(b"data", sig);
}
fn projected(start: ServerLoginStartResult<Suite>) -> Result<(), Error> {
    let pending = Login::<Suite>::start(rng, setup, record, req, id, params)?;
    pending.state.finish(msg, params)?;
    start.state.finish(msg, params)?;
    Ok(())
}
fn extract<T, E>(result: std::result::Result<T, E>) -> T {
    match result { Ok(value) => value, Err(_) => panic!() }
}
fn builder(builder: Builder<'_>) {
    let credential = extract(builder.build());
    credential.start_passkey_registration(user, name, display, None);
}

struct Local;
impl Local {
    fn verify(&self, _: &[u8], _: Sig) {}
    fn finish(&self, _: Msg, _: Params) {}
    fn start_passkey_registration(&self, _: User, _: Name, _: Name, _: Option<List>) {}
}
struct LocalStart { state: Local }
struct LocalBuilder;
impl LocalBuilder { fn build(&self) -> Result<Local, Error> { unimplemented!() } }
fn lookalikes(builder: LocalBuilder, key: Shared<Box<Rc<Local>>>, start: LocalStart) {
    key.verify(b"data", sig);
    start.state.finish(msg, params);
    extract(builder.build()).start_passkey_registration(user, name, display, None);
}
mod local_wrapper {
    use p256::ecdsa::VerifyingKey as Key;
    struct Arc<T>(T);
    impl<T> Arc<T> { fn verify(&self) {} }
    fn lookalike(key: Arc<Key>) { key.verify(); }
}
mod local_trait {
    trait Verifier<T> { fn verify(&self); }
    fn lookalike(key: Box<dyn Verifier<Sig>>) { key.verify(); }
}

struct TlsService { verifier: Shared<rustls::client::WebPkiServerVerifier> }
impl TlsService {
    fn verify(&self) { self.verifier.verify_tls13_signature(msg, cert, sig); }
}
struct LocalTlsVerifier;
impl LocalTlsVerifier { fn verify_tls13_signature(&self) {} }
fn tls_lookalike(verifier: Shared<LocalTlsVerifier>) { verifier.verify_tls13_signature(); }
