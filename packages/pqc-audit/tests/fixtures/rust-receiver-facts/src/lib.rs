use webauthn_rs::prelude::{Webauthn as Authenticator, Passkey, PasskeyAuthentication, PublicKeyCredential};
use opaque_ke::{CipherSuite, CredentialFinalization, ServerLoginParameters};

fn authenticate(auth: &Authenticator, keys: &[Passkey], response: &PublicKeyCredential, state: &PasskeyAuthentication) {
    auth.start_passkey_authentication(keys).unwrap();
    auth.finish_passkey_authentication(response, state).unwrap();
}

fn login<C: CipherSuite>(state: opaque_ke::ServerLogin<C>, message: CredentialFinalization<C>) {
    state.finish(message, ServerLoginParameters::default()).unwrap();
}

struct Local;
impl Local {
    fn finish(&self) {}
    fn start_passkey_authentication(&self) {}
}
fn not_crypto(local: &Local) {
    local.finish();
    local.start_passkey_authentication();
}
