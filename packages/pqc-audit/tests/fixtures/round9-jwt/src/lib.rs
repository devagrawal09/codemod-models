use jsonwebtoken::{decode, decode_header as read_header, jwk::Jwk, DecodingKey, Validation};

pub fn inspect(token: &str) {
    let _ = read_header(token);
}

pub fn verify(token: &str, jwk: &Jwk, validation: &Validation) {
    let key = DecodingKey::from_jwk(jwk).unwrap();
    let _ = decode::<String>(token, &key, validation);
}

mod local {
    fn decode_header(_token: &str) {}
    fn decode<T>(_token: &str) {}
    pub fn verify(_token: &str) {}

    pub fn inspect(token: &str) {
        decode_header(token);
        decode::<String>(token);
        self::verify(token);
    }
}

mod provider;
