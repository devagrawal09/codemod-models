use webpki::EndEntityCert;

pub fn parse(der: &rustls_pki_types::CertificateDer<'_>) -> bool {
    let cert = EndEntityCert::try_from(der);
    cert.is_ok()
}
