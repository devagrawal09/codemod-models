use lettre::{AsyncSmtpTransport, Tokio1Executor};

fn main() {}

pub fn transport(host: &str, use_tls: bool) -> AsyncSmtpTransport<Tokio1Executor> {
    let builder = if use_tls {
        AsyncSmtpTransport::<Tokio1Executor>::relay(host).unwrap()
    } else {
        AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(host)
    };
    builder.build()
}
