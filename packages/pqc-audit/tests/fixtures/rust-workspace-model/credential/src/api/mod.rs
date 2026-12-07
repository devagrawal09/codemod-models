pub mod private_key;
mod caller {
    use super::private_key::PrivateKey as Imported;
    fn allocate(bytes: &[u8]) -> Result<(), ()> {
        let key = Imported::from_cbor(bytes)?;
        key.to_cbor();
        let cose = crate::ctap::data_formats::CoseKey::try_from(bytes)?;
        cose.try_into_ecdh_public_key()?;
        Ok(())
    }
}
