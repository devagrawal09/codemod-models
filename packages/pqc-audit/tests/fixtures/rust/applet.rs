// Applet ECDH: the free function is `shared`, not `diffie_hellman`.
use wasefire_applet_api::crypto::ecdh;

pub fn agree(private: &[u8], public: &[u8]) {
    let _ = ecdh::shared(private, public);
}

pub fn agree_p256(private: &[u8], public: &[u8]) {
    let _ = ecdh::shared(ecdh::Curve::P256 as usize, private, public);
}
