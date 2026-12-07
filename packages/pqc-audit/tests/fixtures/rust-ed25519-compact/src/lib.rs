trait AppSigner {
    type PublicKey;
    type Signature;

    fn public_key(&self) -> Self::PublicKey;
    fn sign(&self, message: &[u8]) -> Self::Signature;
}

#[cfg(feature = "signing")]
pub struct DeviceSigner {
    signing_key: ed25519_compact::SecretKey,
}

#[cfg(feature = "signing")]
impl AppSigner for DeviceSigner {
    type PublicKey = ed25519_compact::PublicKey;
    type Signature = ed25519_compact::Signature;

    fn public_key(&self) -> Self::PublicKey {
        self.signing_key.public_key()
    }

    fn sign(&self, message: &[u8]) -> Self::Signature {
        self.signing_key.sign(message, None)
    }
}

#[cfg(feature = "signing")]
pub fn check(key: &ed25519_compact::SecretKey, msg: &[u8], sig: &ed25519_compact::Signature) -> bool {
    key.public_key().verify(msg, sig).is_ok()
}

#[cfg(feature = "signing")]
pub fn from_seed(seed_bytes: &[u8], msg: &[u8]) -> Option<ed25519_compact::Signature> {
    let seed = ed25519_compact::Seed::from_slice(seed_bytes).ok()?;
    let keys = ed25519_compact::KeyPair::from_seed(seed);
    Some(keys.sk.sign(msg, None))
}

mod local {
    struct SecretKey;

    impl SecretKey {
        fn public_key(&self) -> u32 { 0 }
        fn sign(&self, msg: &[u8], _: Option<()>) -> usize { msg.len() }
    }

    struct DeviceSigner {
        signing_key: SecretKey,
    }

    impl DeviceSigner {
        fn public_key(&self) -> u32 {
            self.signing_key.public_key() // Local public_key lookalike.
        }

        fn sign(&self, message: &[u8]) -> usize {
            self.signing_key.sign(message, None) // Local sign lookalike.
        }
    }
}

pub fn peer(x: &p256::FieldBytes, y: &p256::FieldBytes) -> Option<p256::PublicKey> {
    let point = p256::Sec1Point::from_affine_coordinates(x, y, false);
    p256::PublicKey::from_sec1_bytes(point.as_bytes()).ok()
}
