use pem::parse;

pub fn load(data: &str) -> Vec<u8> {
    parse(data).unwrap().contents().to_vec()
}

pub fn rsa(data: &str) -> Vec<u8> {
    let parsed = parse(data).expect("RSA PRIVATE KEY");
    parsed.contents().to_vec()
}

pub fn cert(data: &str) -> Vec<u8> {
    let parsed = parse(data).expect("CERTIFICATE");
    parsed.contents().to_vec()
}
