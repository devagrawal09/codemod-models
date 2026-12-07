use jsonwebtoken::{DecodingKey, EncodingKey};

pub fn hmac_keys(secret: &[u8]) -> (EncodingKey, DecodingKey) {
    let encoding = EncodingKey::from_secret(secret);
    let decoding = DecodingKey::from_secret(secret);
    (encoding, decoding)
}

pub fn rsa_key(pem: &[u8]) -> Result<EncodingKey, jsonwebtoken::errors::Error> {
    EncodingKey::from_rsa_pem(pem)
}
