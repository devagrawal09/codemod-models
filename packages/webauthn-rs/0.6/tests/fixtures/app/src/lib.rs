use webauthn_rs::prelude::{Passkey, PasskeyAuthentication, PasskeyRegistration, PublicKeyCredential, RegisterPublicKeyCredential};
use webauthn_rs::prelude::{Url, Uuid, WebauthnError};
use webauthn_rs::{Webauthn, WebauthnBuilder};

pub fn build() -> Webauthn {
    let origin = Url::parse("https://idm.example.com").unwrap();
    let builder = WebauthnBuilder::new("example.com", &origin).unwrap();
    builder.rp_name("Example").build().unwrap()
}

pub fn register(webauthn: &Webauthn, user: &str) -> PasskeyRegistration {
    let (_challenge, state) = webauthn.start_passkey_registration(Uuid::new_v4(), user, user, None).unwrap();
    state
}

pub fn finish_register(webauthn: &Webauthn, reg: &RegisterPublicKeyCredential, state: &PasskeyRegistration) -> Result<Passkey, WebauthnError> {
    webauthn.finish_passkey_registration(reg, state)
}

pub fn login(webauthn: &Webauthn, keys: &[Passkey]) -> PasskeyAuthentication {
    webauthn.start_passkey_authentication(keys).unwrap().1
}

pub fn finish_login(webauthn: &Webauthn, cred: &PublicKeyCredential, state: &PasskeyAuthentication) -> bool {
    webauthn.finish_passkey_authentication(cred, state).is_ok()
}

pub fn identify(webauthn: &Webauthn, cred: &PublicKeyCredential) -> bool {
    webauthn.identify_discoverable_authentication(cred).is_ok()
}

mod unrelated {
    pub struct Webauthn;

    impl Webauthn {
        pub fn identify_discoverable_authentication(&self, _: &str) -> bool { true }
    }

    pub fn identify(webauthn: &Webauthn) -> bool {
        webauthn.identify_discoverable_authentication("cached")
    }
}
