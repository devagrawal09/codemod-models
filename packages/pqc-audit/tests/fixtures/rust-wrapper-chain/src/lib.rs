mod operations;
use operations::signing_key as generate;

fn relay() -> rcgen::KeyPair {
    let key = generate();
    key
}

pub fn make() -> rcgen::KeyPair {
    relay()
}

fn discarded() {
    generate();
}

pub fn call_discarded() {
    discarded();
}

pub fn unrelated() {
    let _callback = || relay();
    unrelated_impl::relay();
}

mod unrelated_impl {
    pub fn relay() {}
}

pub fn refresh<K: operations::Rotation>(key: &mut K) {
    key.rotate();
}

pub fn refresh_from<K: operations::Rotation>(key: &mut K) {
    refresh(key);
}

pub fn export(key: &operations::Holder) {
    key.public_key();
}

pub fn call_unrelated() {
    unrelated();
}
