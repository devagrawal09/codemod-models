use pkcs8::PrivateKeyInfo;

pub fn parse(der: &[u8]) -> bool {
    let info = PrivateKeyInfo::try_from(der);
    info.is_ok()
}
