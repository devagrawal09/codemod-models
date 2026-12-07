use wasefire::crypto::cbc;
use wasefire::crypto::ecdsa::{P256, P384, Private, Public};
use wasefire::crypto::ecdh::{self, Shared};
use wasefire::crypto::ed25519::{Private as EdPrivate, Public as EdPublic};
use wasefire::crypto::hash;
use wasefire_applet_api::crypto::ecdsa as applet_ecdsa;
use wasefire_board_api::crypto::P256Ecdsa;

pub fn p256_keygen() {
    let _key: Private<P256> = Private::generate().unwrap();
}

pub fn opensk_keygen() -> Private<P256> {
    Private::generate().unwrap()
}

pub fn p384_keygen() {
    let _key: Private<P384> = Private::generate().unwrap();
}

pub fn p256_sign(key: &Private<P256>, message: &[u8]) {
    let mut r = [0u8; 32];
    let mut s = [0u8; 32];
    key.sign(message, &mut r, &mut s).unwrap();
    let _ = Public::import(&r, &s);
}

pub fn ecdh_agree() {
    let private = ecdh::Private::generate().unwrap();
    let public = ecdh::Public::import(&[0u8; 32], &[0u8; 32]).unwrap();
    let shared: Shared<ecdh::P256> = Shared::new(&private, &public).unwrap();
    let mut x = [0u8; 32];
    let _ = shared.export(&mut x);
}

pub fn ed25519_sign() {
    let key = EdPrivate::generate().unwrap();
    let mut r = [0u8; 32];
    let mut s = [0u8; 32];
    key.sign(b"m", &mut r, &mut s).unwrap();
    let public = EdPublic::import(&[0u8; 32]).unwrap();
    let _ = public.verify(b"m", &r, &s);
}

pub fn applet_generate() {
    let _ = applet_ecdsa::generate(applet_ecdsa::Curve::P256 as usize);
}

pub fn board_generate() {
    let _ = wasefire_board_api::crypto::P256Ecdsa::generate(&mut [0u8; 32]);
}

pub fn symmetric() {
    let _ = hash::sha256(b"m");
    let _ = hash::hmac_sha256(b"k", b"m");
    let _ = cbc::encrypt(&[0u8; 32], &[0u8; 16], &mut [0u8; 16]);
}

fn serialize(wrapped: &[u8]) -> Result<(), wasefire::Error> {
    let key = EdPrivate::import(wrapped)?;
    let public = key.public()?;
    let _ = key.export()?;
    public.export(&mut [0u8; 32])
}

struct Local;
impl Local {
    fn public(&self) -> &Self { self }
    fn export(&self, _: &mut [u8; 32]) {}
}
fn unrelated(key: &Local) {
    key.public().export(&mut [0u8; 32]);
}

fn ecdh_public(
    private: &ecdh::Private<ecdh::P384>,
    public: &ecdh::Public<ecdh::P256>,
) -> Result<(), wasefire::Error> {
    let _ = private.public()?;
    public.export(&mut [0u8; 32], &mut [0u8; 32])
}
