use russh::keys::{Algorithm, PrivateKey as SshPrivateKey};

pub async fn load_remote_keys() -> Result<Vec<SshPrivateKey>, ()> {
    Ok(Vec::new())
}

pub async fn load_local_keys() -> Result<Vec<PrivateKey>, ()> {
    Ok(Vec::new())
}

pub struct PrivateKey(PublicKey);
pub struct PublicKey;
impl PrivateKey {
    pub fn public_key(&self) -> &PublicKey { &self.0 }
}
impl PublicKey {
    pub fn to_openssh(&self) -> Result<String, ()> { Ok(String::new()) }
}

pub fn local_key() -> PrivateKey { PrivateKey(PublicKey) }

pub mod fake {
    mod russh {
        pub mod keys {
            pub type PrivateKey = crate::PrivateKey;
        }
    }
    use russh::keys::PrivateKey as SshPrivateKey;
    pub async fn load_remote_keys() -> Result<Vec<SshPrivateKey>, ()> {
        Ok(Vec::new())
    }
}
