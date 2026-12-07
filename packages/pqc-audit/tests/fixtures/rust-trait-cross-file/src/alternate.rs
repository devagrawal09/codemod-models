use crate::Rotation as Rotate;

pub struct Alternate;

impl Rotate for Alternate {
    fn rotate(&mut self) {
        // The model knows this is keygen, but not what the key will be used for.
        let _key = p256::SecretKey::generate();
    }
}
