use p384::ecdsa::VerifyingKey;

pub fn issue() {
    rcgen::generate_simple_self_signed(vec![]);
    rcgen::KeyPair::generate();
    x509_parser::parse_x509_certificate(b"");
}

pub struct Helper;

impl Helper {
    pub fn verify(&self, key: VerifyingKey) {
        key
            .verify(b"", todo!());
    }

    pub fn sign(&self) {}
}

pub fn deferred() {
    let _unused = || rcgen::KeyPair::generate();
}
