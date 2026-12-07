use webpki::EndEntityCert;

pub fn parse(der: &rustls_pki_types::CertificateDer<'_>) -> bool {
    let cert = EndEntityCert::try_from(der);
    cert.is_ok()
}

pub fn verify_mldsa(cert: &EndEntityCert<'_>, msg: &[u8], sig: &[u8]) -> bool {
    EndEntityCert::verify_signature(cert, webpki::aws_lc_rs::ML_DSA_44, msg, sig).is_ok()
}

pub fn verify_ecdsa(cert: &EndEntityCert<'_>, msg: &[u8], sig: &[u8]) -> bool {
    EndEntityCert::verify_signature(cert, webpki::ring::ECDSA_P256_SHA256, msg, sig).is_ok()
}

pub fn verify_rsa(cert: &EndEntityCert<'_>, msg: &[u8], sig: &[u8]) -> bool {
    EndEntityCert::verify_signature(cert, webpki::aws_lc_rs::RSA_PKCS1_2048_8192_SHA256, msg, sig).is_ok()
}
