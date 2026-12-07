use jsonwebtoken::{decode as verify_token, encode as issue_token, Algorithm, EncodingKey, Header, Validation};
use vaultrs::client::VaultClientSettingsBuilder as VaultSettings;

fn attempts(claims: &Claims, token: &str, private_key: &EncodingKey, public_key: &jsonwebtoken::DecodingKey) {
    issue_token(&Header::new(Algorithm::RS256), claims, private_key);
    verify_token::<Claims>(token, public_key, &Validation::new(Algorithm::RS256));
    jsonwebtoken::encode(&Header::default(), claims, &EncodingKey::from_secret(b"test"));
    jsonwebtoken::decode_header(token);
    VaultSettings::default();
}

mod local {
    pub fn encode(_: &str) {}
    pub fn decode(_: &str) {}
}

fn unrelated(text: &str) {
    use local::{decode, encode};
    encode(text);
    decode(text);
    local::decode(text);
    other_crate::encode(text);
}

fn shadowed(text: &str) {
    mod jsonwebtoken {
        pub fn decode(_: &str) {}
    }
    jsonwebtoken::decode(text);
    let issue_token = |_: &str| {};
    issue_token(text);
}
