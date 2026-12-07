use webauthn_rs::prelude::*;

pub fn build(origin: &Url) -> Webauthn {
    WebauthnBuilder::new("example.com", origin).unwrap().build().unwrap()
}
