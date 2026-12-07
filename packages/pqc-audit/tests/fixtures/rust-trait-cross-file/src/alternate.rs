use crate::Rotation as Rotate;

pub struct Alternate;

impl Rotate for Alternate {
    fn rotate(&mut self) {
        // The model knows this is keygen, but not what the key will be used for.
        let _key = p256::SecretKey::generate();
    }
}

impl crate::KeyAction for Alternate {
    fn prepare(&mut self) {
        use rsa::pkcs8::DecodePublicKey;
        let _key = rsa::PublicKey::from_public_key_pem("");
    }
}
