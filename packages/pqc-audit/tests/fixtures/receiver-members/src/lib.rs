use wasefire::crypto::ecdh::{P256, Private, Public};

trait PublicKey {
    fn public_key(&self) -> Public<P256>;
}
trait Backend {
    type Key: PublicKey;
}

struct Hardware(Private<P256>);
impl PublicKey for Hardware {
    fn public_key(&self) -> Public<P256> {
        self.0.public().unwrap()
    }
}
struct Token;
impl Backend for Token {
    type Key = Hardware;
}

type Key<B> = <B as Backend>::Key;
struct Holder<B: Backend> {
    key: Key<B>,
}
impl<B: Backend> Holder<B> {
    fn extract(&self) -> Public<P256> {
        self.key.public_key()
    }
}

struct Own;
impl Own {
    fn public(&self) {}
    fn export(&self, _: &mut [u8], _: &mut [u8]) {}
}
fn serialize(pk: &Public<P256>, own: &Own, x: &mut [u8], y: &mut [u8]) {
    pk.export(x, y);
    own.public();
    own.export(x, y);
}
