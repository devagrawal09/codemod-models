use vaultrs::client::{VaultClient, VaultClientSettingsBuilder as Settings};
use vaultrs::{pki, ssh, transit};

pub fn tls(mut settings: Settings, identity: Option<reqwest::Identity>) {
    settings.address("https://vault.example");
    settings.verify(false);
    settings.ca_certs(vec!["ca.pem".into()]);
    settings.identity(identity);
    settings.proxy("http://proxy.example");
    let _ = VaultClient::new(settings.build().unwrap());
}

pub async fn remote(client: &VaultClient) {
    let _ = ssh::ca::generate(client, "ssh").await;
    let _ = ssh::ca::sign(client, "ssh", "user", "public key", None).await;
    let _ = ssh::verify_otp(client, "otp", "code").await;
    let _ = pki::cert::ca::sign_self_issued(client, "pki", "certificate").await;
    let _ = transit::generate::hmac(client, "transit", "key", "abc", None).await;
}

struct Checker;
impl Checker {
    fn verify(&self, _enabled: bool) {}
}
fn unrelated(checker: Checker) {
    checker.verify(false);
}

use vaultrs::api::transit::{requests::{CreateKeyRequest, SignDataRequest}, KeyType, SignatureAlgorithm};

pub async fn transit_keys(client: &VaultClient) {
    let _ = transit::key::create(client, "transit", "key", None).await;
    let _ = transit::key::create(client, "transit", "key", Some(CreateKeyRequest::builder().key_type(KeyType::EcdsaP384))).await;
    let _ = transit::data::sign(client, "transit", "key", "YWJj", Some(SignDataRequest::builder().signature_algorithm(SignatureAlgorithm::Pss))).await;
}
