pub mod api;
pub mod ctap {
    pub mod data_formats {
        pub struct CoseKey;
        impl TryFrom<&[u8]> for CoseKey {
            type Error = ();
            fn try_from(_: &[u8]) -> Result<Self, ()> { Ok(Self) }
        }
        impl CoseKey {
            pub fn try_into_ecdh_public_key(self) -> Result<(), ()> { Ok(()) }
        }
    }
}

mod reexport {
    pub use crate::api::private_key::PrivateKey as Credential;
}

fn through_alias() -> Result<(), ()> {
    let key = self::reexport::Credential::new_ecdsa()?;
    key.sign_and_encode(b"m");
    Ok(())
}

fn unrelated_same_crate() {
    struct PrivateKey;
    impl PrivateKey {
        fn new_ecdsa() -> Self { Self }
        fn sign_and_encode(&self, _: &[u8]) {}
    }
    PrivateKey::new_ecdsa().sign_and_encode(b"m");
}
