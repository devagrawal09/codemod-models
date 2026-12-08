use russh::keys::{PrivateKey as Identity, PublicKey};
use russh::keys::ssh_key::private::KeypairData;

fn inspect(private: &Identity, public: &PublicKey, data: &KeypairData) -> (bool, bool, bool) {
    let is_rsa = private.key_data().is_rsa();
    let _context = (data.is_rsa(), russh::keys::Algorithm::Ed25519);
    (is_rsa, public.key_data().is_rsa(), _context.0)
}

mod local {
    struct PrivateKey;
    struct KeypairData;
    impl PrivateKey {
        fn key_data(&self) -> KeypairData { KeypairData }
    }
    impl KeypairData {
        fn is_rsa(&self) -> bool { false }
    }
    fn lookalike(key: &PrivateKey, data: &KeypairData) -> (bool, bool) {
        (key.key_data().is_rsa(), data.is_rsa())
    }
}
