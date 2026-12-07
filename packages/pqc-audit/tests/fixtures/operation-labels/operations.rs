use lettre::{AsyncSmtpTransport as Relay, Tokio1Executor};
use opaque_ke::{ClientLogin, ServerRegistration};
use russh::keys::{encode_pkcs8_pem as write_key, PrivateKey};
use wasefire::crypto::ecdsa::{P256, Private};

fn uses(key: &PrivateKey, bytes: &[u8], host: &str, rng: &mut Rng) {
    Relay::<Tokio1Executor>::relay(host);
    lettre::transport::smtp::SmtpTransport::starttls_relay(host);
    write_key(key, &mut Vec::new());
    Private::<P256>::import(bytes);
    ServerRegistration::<Suite>::deserialize(bytes);
    ClientLogin::<Suite>::start(rng, bytes);
}

mod lookalikes {
    struct Relay;
    struct Private;

    impl Relay {
        fn relay(_: &str) {}
    }

    impl Private {
        fn import(_: &[u8]) {}
    }

    fn write_key(_: &[u8]) {}

    fn unrelated(bytes: &[u8], host: &str) {
        Relay::relay(host);
        Private::import(bytes);
        write_key(bytes);
    }
}
