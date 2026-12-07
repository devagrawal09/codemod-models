pub mod api {
    pub mod private_key {
        pub struct PrivateKey;
        impl PrivateKey {
            pub fn new_ecdsa() -> Self { Self }
            pub fn sign_and_encode(&self, _: &[u8]) {}
        }
    }
}
mod opensk {
    pub use super::api;
}
mod bridge {
    pub use authenticator::api::private_key::PrivateKey as Real;
    pub use crate::api::private_key::PrivateKey as Fake;
}
fn qualified_lookalikes() {
    let a = crate::opensk::api::private_key::PrivateKey::new_ecdsa();
    let b = self::bridge::Fake::new_ecdsa();
    a.sign_and_encode(b"x");
    b.sign_and_encode(b"x");
}
fn workspace_consumer() -> Result<(), ()> {
    let key = self::bridge::Real::new_ecdsa()?;
    key.sign_and_encode(b"m");
    Ok(())
}
