use openssl::ec::{EcGroup, EcKey};
use openssl::hash::MessageDigest;
use openssl::nid::Nid;
use openssl::pkey::{PKey, Private, Public};
use openssl::rsa::Rsa;
use openssl::sign::{Signer, Verifier};
use openssl::ssl::{SslConnector, SslMethod, SslVerifyMode, SslVersion};

pub fn rsa_key() -> PKey<Private> {
    let rsa = Rsa::generate(2048).unwrap();
    PKey::from_rsa(rsa).unwrap()
}

pub fn ec_key() -> EcKey<Private> {
    let group = EcGroup::from_curve_name(Nid::X9_62_PRIME256V1).unwrap();
    EcKey::generate(&group).unwrap()
}

pub fn ed_key() -> PKey<Private> {
    PKey::generate_ed25519().unwrap()
}

pub fn sign(key: &PKey<Private>, data: &[u8]) -> Vec<u8> {
    let mut signer = Signer::new(MessageDigest::sha256(), key).unwrap();
    signer.sign_oneshot_to_vec(data).unwrap()
}

pub fn verify(key: &PKey<Public>, data: &[u8], sig: &[u8]) -> bool {
    let mut verifier = Verifier::new(MessageDigest::sha256(), key).unwrap();
    verifier.verify_oneshot(sig, data).unwrap()
}

pub fn connector() -> SslConnector {
    let mut builder = SslConnector::builder(SslMethod::tls()).unwrap();
    builder.set_verify(SslVerifyMode::NONE);
    builder.set_min_proto_version(Some(SslVersion::TLS1_2)).unwrap();
    builder.set_groups_list("X25519MLKEM768:X25519").unwrap();
    builder.build()
}

pub fn digest(data: &[u8]) -> usize {
    openssl::sha::sha256(data).len()
}

pub fn trust(mut builder: openssl::ssl::SslConnectorBuilder, store: openssl::x509::store::X509Store) {
    builder.set_cert_store(store);
}

struct LocalBuilder;

impl LocalBuilder {
    fn set_cert_store(&mut self, _store: ()) {}
}

fn lookalike(mut builder: LocalBuilder) {
    builder.set_cert_store(());
}
