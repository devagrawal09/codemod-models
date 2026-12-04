pub struct Builder;

impl Builder {
    pub fn with_root_certificates(self) -> Self {
        self
    }
}

pub fn build(b: Builder) -> Builder {
    b.with_root_certificates()
}
