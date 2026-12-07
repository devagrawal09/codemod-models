use webrtc::peer_connection::{
    crypto::SignatureScheme, PeerConnectionBuilder as Builder, RTCCertificate,
    RTCConfigurationBuilder, SettingEngineBuilder,
};

async fn configure() {
    let _ = Builder::new();
    let cert = RTCCertificate::generate(todo!(), SignatureScheme::EcdsaP256Sha256, todo!()).unwrap();
    let pem = cert.serialize_pem().unwrap();
    let loaded = RTCCertificate::from_pem(&pem, todo!()).unwrap();
    let _ = loaded.get_fingerprints(todo!());
    let _ = RTCCertificate::generate_from_signing_key(todo!(), SignatureScheme::Ed25519, todo!());
    let config = RTCConfigurationBuilder::new()
        .with_ice_servers(vec![])
        .with_certificates(vec![loaded])
        .build();
    let settings = SettingEngineBuilder::new()
        .with_crypto_provider(todo!())
        .with_dtls_cipher_suites(vec![])
        .build();
    let _ = Builder::new().with_configuration(config)
        .with_setting_engine(settings).with_udp_addrs(vec![]).build().await;
    let _ = Other.build();
}

struct Other;
impl Other { fn build(self) {} }
