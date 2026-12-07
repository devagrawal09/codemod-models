use p256::ecdsa::SigningKey;

trait Env { type Key: Signing; }
trait Signing {
    fn sign(&self, msg: &[u8]);
    fn verify(&self, msg: &[u8]);
}

struct Software;
impl Signing for Software {
    fn sign(&self, msg: &[u8]) {
        let key: SigningKey = todo!();
        key.sign(msg);
    }
    fn verify(&self, _msg: &[u8]) {}
}

type Key<E> = <E as Env>::Key;

fn via_projection<E: Env>(key: &Key<E>, msg: &[u8]) {
    key.sign(msg);
    key.verify(msg);
}

fn via_trait<K: Signing>(key: &K, msg: &[u8]) {
    key.sign(msg);
}

fn via_dyn(key: &dyn Signing, msg: &[u8]) {
    key.sign(msg);
}

fn via_concrete(key: &Software, msg: &[u8]) {
    <Software as Signing>::sign(key, msg);
}

trait MaybeSigning { fn sign(&self, msg: &[u8]); }
impl MaybeSigning for Software {
    fn sign(&self, msg: &[u8]) {
        let key: SigningKey = todo!();
        key.sign(msg);
    }
}
struct Noop;
impl MaybeSigning for Noop {
    fn sign(&self, _: &[u8]) {}
}
fn ambiguous(key: &dyn MaybeSigning, msg: &[u8]) {
    key.sign(msg);
}

struct SoftwareEnv;
impl Env for SoftwareEnv {
    type Key = Software;
}
