use crate::Rotation;

pub struct Default;

impl Rotation for Default {
    fn rotate(&mut self) {
        let _key = rcgen::KeyPair::generate();
    }
}

pub struct NoOp;

impl Rotation for NoOp {
    fn rotate(&mut self) {}
}

impl crate::KeyAction for Default {
    fn prepare(&mut self) {
        let _key = rcgen::KeyPair::generate();
    }
}
