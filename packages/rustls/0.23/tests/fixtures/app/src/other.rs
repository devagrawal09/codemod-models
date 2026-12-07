pub struct Builder;

impl Builder {
    pub fn with_root_certificates(self) -> Self {
        self
    }
}

pub fn build(b: Builder) -> Builder {
    b.with_root_certificates()
}

struct CryptoProvider {
    kx_groups: Vec<u8>,
}

fn lookalike() {
    const X25519MLKEM768: u8 = 0;
    let _ = CryptoProvider { kx_groups: vec![X25519MLKEM768] };
}
