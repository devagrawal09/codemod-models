use aws_sdk_kms::{Client as AwsClient, types::{EncryptionAlgorithmSpec, KeySpec, KeyUsageType, SigningAlgorithmSpec}};
use azure_security_keyvault_keys::{
    KeyClient,
    models::{CreateKeyParameters, CurveName, EncryptionAlgorithm, KeyOperationParameters, KeyType, SignParameters, SignatureAlgorithm, VerifyParameters},
};
use google_cloud_kms::{
    client::Client as GoogleClient,
    grpc::kms::v1::{
        AsymmetricDecryptRequest, AsymmetricSignRequest, CreateCryptoKeyRequest, CryptoKey, CryptoKeyVersionTemplate,
        EncryptRequest, GetPublicKeyRequest, MacVerifyRequest,
        crypto_key_version::CryptoKeyVersionAlgorithm,
        key_management_service_client::KeyManagementServiceClient,
    },
};

pub async fn aws(client: &AwsClient, unknown: SigningAlgorithmSpec) {
    let _ = client.create_key().key_spec(KeySpec::Rsa3072).key_usage(KeyUsageType::SignVerify).send().await;
    let _ = client.create_key().set_key_spec(Some(KeySpec::MlDsa65)).key_usage(KeyUsageType::SignVerify).send().await;
    let _ = client.create_key().key_spec(KeySpec::MlKem768).key_usage(KeyUsageType::EncapsulateDecapsulate).send().await;
    let _ = client.create_key().key_spec(KeySpec::Hmac256).key_usage(KeyUsageType::GenerateVerifyMac).send().await;
    let _ = client.create_key().key_spec(KeySpec::Rsa2048).key_spec(KeySpec::SymmetricDefault).send().await;
    let _ = client.create_key().send().await;
    let _ = client.sign().signing_algorithm(SigningAlgorithmSpec::RsassaPssSha256).send().await;
    let _ = client.verify().set_signing_algorithm(Some(SigningAlgorithmSpec::EcdsaSha384)).send().await;
    let _ = client.sign().signing_algorithm(unknown).send().await;
    let _ = client.get_public_key().key_id("test-key").send().await;
    let _ = client.encrypt().encryption_algorithm(EncryptionAlgorithmSpec::RsaesOaepSha256).send().await;
    let _ = client.encrypt().encryption_algorithm(EncryptionAlgorithmSpec::SymmetricDefault).send().await;
    let _ = client.decrypt().send().await;
    let _ = client.verify_mac().send().await;
}

pub async fn google(client: &GoogleClient) {
    let _ = client.create_crypto_key(CreateCryptoKeyRequest {
        crypto_key: Some(CryptoKey {
            version_template: Some(CryptoKeyVersionTemplate { algorithm: CryptoKeyVersionAlgorithm::EcSignP256Sha256 as i32, ..Default::default() }),
            ..Default::default()
        }), ..Default::default()
    }, None).await;
    let req = CreateCryptoKeyRequest {
        crypto_key: Some(CryptoKey {
            version_template: Some(CryptoKeyVersionTemplate { algorithm: 8, ..Default::default() }),
            ..Default::default()
        }), ..Default::default()
    };
    let _ = client.create_crypto_key(req, None).await;
    let _ = client.create_crypto_key(CreateCryptoKeyRequest {
        crypto_key: Some(CryptoKey {
            version_template: Some(CryptoKeyVersionTemplate { algorithm: 32, ..Default::default() }),
            ..Default::default()
        }), ..Default::default()
    }, None).await;
    let _ = client.asymmetric_sign(AsymmetricSignRequest::default(), None).await;
    let _ = client.get_public_key(GetPublicKeyRequest::default(), None).await;
    let _ = client.encrypt(EncryptRequest::default(), None).await;
    let _ = client.mac_verify(MacVerifyRequest::default(), None).await;
}

pub async fn raw_google(client: &mut KeyManagementServiceClient<tonic::transport::Channel>) {
    let _ = client.asymmetric_decrypt(AsymmetricDecryptRequest::default()).await;
}

pub async fn azure(client: &KeyClient) {
    let rsa = CreateKeyParameters { kty: Some(KeyType::RsaHsm), key_size: Some(4096), ..Default::default() };
    let _ = client.create_key("rsa", rsa.try_into().unwrap(), None).await;
    let _ = client.create_key("ec", CreateKeyParameters {
        kty: Some(KeyType::Ec), curve: Some(CurveName::P256K), ..Default::default()
    }.try_into().unwrap(), None).await;
    let _ = client.create_key("oct", CreateKeyParameters {
        kty: Some(KeyType::OctHsm), ..Default::default()
    }.try_into().unwrap(), None).await;
    let _ = client.sign("rsa", SignParameters { algorithm: Some(SignatureAlgorithm::Ps256), ..Default::default() }.try_into().unwrap(), None).await;
    let _ = client.verify("ec", "version", VerifyParameters { algorithm: Some(SignatureAlgorithm::Es256), ..Default::default() }.try_into().unwrap(), None).await;
    let _ = client.sign("oct", SignParameters { algorithm: Some(SignatureAlgorithm::Hs256), ..Default::default() }.try_into().unwrap(), None).await;
    let _ = client.encrypt("rsa", KeyOperationParameters { algorithm: Some(EncryptionAlgorithm::RsaOaep256), ..Default::default() }.try_into().unwrap(), None).await;
    let _ = client.encrypt("oct", KeyOperationParameters { algorithm: Some(EncryptionAlgorithm::A256Gcm), ..Default::default() }.try_into().unwrap(), None).await;
    let _ = client.get_key("rsa", None).await;
}

struct LocalClient;
impl LocalClient {
    fn sign(&self, _: SigningAlgorithmSpec) {}
    fn get_public_key(&self) {}
}
fn lookalikes(local: &LocalClient) {
    local.sign(SigningAlgorithmSpec::RsassaPssSha256);
    local.get_public_key();
}

pub async fn unrelated_enum(client: &AwsClient) {
    let _ = client.encrypt().key_id(format!("{:?}", EncryptionAlgorithmSpec::RsaesOaepSha256)).send().await;
}

pub async fn aws_pq(client: &AwsClient) {
    let _ = client.sign().signing_algorithm(SigningAlgorithmSpec::MlDsaShake256).send().await;
    let _ = client.encapsulate().encapsulation_algorithm(aws_sdk_kms::types::EncapsulationAlgorithmSpec::MlKem).send().await;
}
