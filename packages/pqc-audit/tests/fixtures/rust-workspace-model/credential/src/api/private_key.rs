pub struct PrivateKey;
pub type ApiResult<T> = Result<T, ()>;
impl PrivateKey {
    pub fn new_ecdsa() -> Result<Self, ()> { Ok(Self) }
    pub fn from_cbor(_: &[u8]) -> ApiResult<Self> { Ok(Self) }
    pub fn to_cbor(&self) -> Vec<u8> { Vec::new() }
    pub fn sign_and_encode(&self, _: &[u8]) -> Vec<u8> { Vec::new() }
}
