use spki::SubjectPublicKeyInfoRef;

pub fn parse(der: &[u8]) -> bool {
    let info = SubjectPublicKeyInfoRef::try_from(der);
    info.is_ok()
}
