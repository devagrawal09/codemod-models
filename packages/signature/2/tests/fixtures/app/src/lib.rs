use signature::Verifier;

pub fn check<V: Verifier<S>, S>(v: &V, msg: &[u8], s: &S) -> bool {
    v.verify(msg, s).is_ok()
}

pub struct Local;

impl Local {
    pub fn verify(&self) -> bool {
        true
    }
}

pub fn local(l: Local) -> bool {
    l.verify()
}
