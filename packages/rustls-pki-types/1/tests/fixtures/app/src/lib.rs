use rustls_pki_types::{pem::PemObject, CertificateDer as External};
struct CertificateDer;
impl CertificateDer {
    fn pem_slice_iter(_: &[u8]) {}
    fn pem_reader_iter(_: &[u8]) {}
}
fn main() {
    let _ = External::pem_slice_iter(b"sample");
    let _ = rustls_pki_types::CertificateDer::pem_reader_iter(&b"sample"[..]);
    CertificateDer::pem_slice_iter(b"sample");
    CertificateDer::pem_reader_iter(b"sample");
}
