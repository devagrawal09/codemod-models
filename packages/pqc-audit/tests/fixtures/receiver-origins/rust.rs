use p256::ecdsa::SigningKey as Key;
use vaultrs::client::VaultClientSettingsBuilder as Builder;

type Signer = Key;
type Alias = Signer;
type TicketAlias = Ticket;

struct Ticket;
impl Ticket {
    fn new() -> Self { Self }
    fn sign(&self, _: &[u8]) {}
    fn verify(&self, _: bool) {}
}

fn from_alias(key: &Alias, msg: &[u8]) { key.sign(msg); }
fn fallible(pem: &str, msg: &[u8]) -> Result<(), Error> {
    let key = Alias::from_pkcs8_pem(pem)?;
    key.sign(msg);
    let key = Key::from_pkcs8_pem(pem).unwrap();
    key.sign(msg);
    let key = match Key::from_pkcs8_pem(pem) {
        Ok(loaded) => loaded,
        Err(err) => return Err(err),
    };
    key.sign(msg);
    Ok(())
}

fn make_builder() -> Builder { Builder::default() }
fn settings(local: TicketAlias) {
    let mut builder = Builder::default();
    builder.verify(false);
    let mut returned = make_builder();
    returned.verify(true);
    local.verify(false);
    let local = Ticket::new();
    local.sign(&Key::from_pkcs8_pem("example").unwrap().to_bytes());
    let local = choose(Key::from_pkcs8_pem("example"));
    local.verify(true);
}

fn choose(_: Result<Key, Error>) -> Ticket { Ticket::new() }

fn ssh(line: &str) -> Result<(), Error> {
    let key = russh::keys::PublicKey::from_openssh(line)?;
    key.to_openssh();
    Ok(())
}

fn other_config(settings: vaultrs::client::VaultClientSettings) {
    settings.verify(true);
}

type RingSigner = ring::signature::Ed25519KeyPair;
fn ring_sign(key: &RingSigner, message: &[u8]) { key.sign(message); }

use rsa::{Pkcs1v15Encrypt, RsaPublicKey};
use rsa::pkcs1::DecodeRsaPublicKey;
use rsa::pkcs8::DecodePublicKey;

struct Envelope;
impl Envelope {
    fn encrypt_with_fallback(&self, key: &str, msg: &[u8]) -> Result<Vec<u8>, Error> {
        let key = RsaPublicKey::from_public_key_pem(key)
            .or_else(|_| RsaPublicKey::from_pkcs1_pem(key))
            .map_err(|error| Error::new(error.to_string()))?;
        let ciphertext = key
            .encrypt(&mut rsa::rand_core::OsRng, Pkcs1v15Encrypt, msg)
            .map_err(|error| Error::new(error.to_string()))?;
        Ok(ciphertext)
    }
}

fn unresolved_fallback(pem: &str, msg: &[u8]) -> Result<Vec<u8>, Error> {
    let key = RsaPublicKey::from_public_key_pem(pem)
        .or_else(|_| external::fallback(RsaPublicKey::from_pkcs1_pem(pem)))
        .map_err(Error::from)?;
    key.encrypt(&mut rsa::rand_core::OsRng, Pkcs1v15Encrypt, msg)
        .map_err(Error::from)
}
