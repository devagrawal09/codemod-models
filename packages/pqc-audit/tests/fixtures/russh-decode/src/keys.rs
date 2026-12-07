use russh::keys::{Algorithm, HashAlg, PrivateKey, decode_secret_key, load_secret_key};

// Grouped `use russh::keys::{..., decode_secret_key, ...}`, call inside a closure with `?`.
pub async fn load_client_keys(pem: String) -> Result<PrivateKey, String> {
    let key = pem
        .clone()
        .and_then(|text| Ok(decode_secret_key(text.as_str(), None)?));
    let _loaded = load_secret_key(&pem, None)?;
    let _ = (Algorithm::Ed25519, HashAlg::Sha256);
    key
}
