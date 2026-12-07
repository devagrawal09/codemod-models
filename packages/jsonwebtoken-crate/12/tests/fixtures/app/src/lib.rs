use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};

#[derive(serde::Serialize, serde::Deserialize)]
pub struct Claims {
    sub: String,
    exp: u64,
}

pub fn sign_rs(claims: &Claims, pem: &[u8]) -> String {
    let key = EncodingKey::from_rsa_pem(pem).unwrap();
    encode(&Header::new(Algorithm::RS256), claims, &key).unwrap()
}

pub fn verify_es(token: &str, pem: &[u8]) -> Claims {
    let key = DecodingKey::from_ec_pem(pem).unwrap();
    let validation = Validation::new(Algorithm::ES256);
    decode::<Claims>(token, &key, &validation).unwrap().claims
}

pub fn sign_hs(claims: &Claims, secret: &[u8]) -> String {
    jsonwebtoken::encode(&Header::default(), claims, &EncodingKey::from_secret(secret).unwrap()).unwrap()
}

pub fn ed_key(pem: &[u8]) -> EncodingKey {
    EncodingKey::from_ed_pem(pem).unwrap()
}

pub fn peek(token: &str) -> Claims {
    jsonwebtoken::dangerous::insecure_decode::<Claims>(token).unwrap().claims
}

pub fn untrusted_header(token: &str) {
    let _ = jsonwebtoken::decode_header(token);
}

fn decode_header(_token: &str) {}
fn local(token: &str) { decode_header(token); }
