use opensk::api::private_key::PrivateKey as CredentialKey;
use opensk::ctap::data_formats::{CoseKey, SignatureAlgorithm};
use opensk::env::{EcdhPk, EcdsaPk, Env};
use opensk::ctap::status_code::CtapResult;

fn credential<E: Env>(env: &mut E, alg: SignatureAlgorithm, value: sk_cbor::Value) -> CtapResult<()> {
    let _ = CredentialKey::<E>::new(env, alg)?;
    let key = CredentialKey::<E>::new_ecdsa(env)?;
    let _ = key.get_pub_key()?;
    let _ = key.sign_and_encode(b"message")?;
    let _ = key.to_cbor();
    let imported = CredentialKey::<E>::from_cbor(value)?;
    let _ = imported.export();
    Ok(())
}

fn cose<E: Env>(ecdh: EcdhPk<E>, ecdsa: EcdsaPk<E>, data: sk_cbor::Value) -> CtapResult<()> {
    let _ = CoseKey::from_ecdh_public_key::<E>(ecdh);
    let _ = CoseKey::from_ecdsa_public_key::<E>(ecdsa);
    let cose = CoseKey::try_from(data)?;
    let _ = cose.try_into_ecdh_public_key::<E>()?;
    Ok(())
}

#[cfg(feature = "ed25519")]
fn ed25519<E: Env>(pk: opensk::env::Ed25519Pk<E>) {
    let _ = CoseKey::from_ed25519_public_key::<E>(pk);
}

struct Local;
impl Local {
    fn sign_and_encode(&self, _: &[u8]) {}
    fn try_into_ecdh_public_key(&self) {}
}

fn unrelated(env: impl Env, local: Local) {
    let _ = opensk::Ctap::new(env);
    local.sign_and_encode(b"message");
    local.try_into_ecdh_public_key();
}
