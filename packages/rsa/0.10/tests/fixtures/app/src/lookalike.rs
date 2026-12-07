use rsa::RsaPublicKey;

pub fn size(key: &RsaPublicKey) -> usize {
    rsa::traits::PublicKeyParts::size(key)
}

pub fn check(data: &[u8]) -> bool {
    let token = external::parse(data);
    token.verify(data)
}
