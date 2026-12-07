mod default;
#[cfg(feature = "alternate")]
mod alternate;

pub trait Rotation {
    fn rotate(&mut self);
}

pub fn refresh<K: Rotation>(key: &mut K) {
    key.rotate();
}

pub fn refresh_from<K: Rotation>(key: &mut K) {
    refresh(key);
}

pub struct Lookalike;
impl Lookalike {
    fn rotate(&mut self) {}
}

pub fn rotate_lookalike(key: &mut Lookalike) {
    key.rotate();
}

pub fn rotate_noop(key: &mut default::NoOp) {
    <default::NoOp as Rotation>::rotate(key);
}

pub trait KeyAction {
    fn prepare(&mut self);
}

pub fn prepare_key<K: KeyAction>(key: &mut K) {
    key.prepare();
}
