use p256::ecdsa::{SigningKey as Secret, VerifyingKey};
use p256::PublicKey;

struct Holder(Secret);

impl Holder {
    fn verifying_key(&self) -> VerifyingKey {
        VerifyingKey::from(&self.0)
    }
}

fn extract(by_ref: &Secret, owned: Secret) {
    let _ = VerifyingKey::from(by_ref);
    let _ = VerifyingKey::from(owned);
}

fn different_overload(public: PublicKey, same_key: VerifyingKey) {
    let _ = VerifyingKey::from(&public);
    let _ = VerifyingKey::from(same_key);
}

mod local {
    struct SigningKey;
    struct VerifyingKey;
    impl From<&SigningKey> for VerifyingKey {
        fn from(_: &SigningKey) -> Self { Self }
    }

    fn lookalike(key: &SigningKey) {
        let _ = VerifyingKey::from(key);
    }

    fn wrong_operand(key: &SigningKey) {
        let _ = p256::ecdsa::VerifyingKey::from(key);
    }

    impl From<&SigningKey> for p256::ecdsa::VerifyingKey {
        fn from(_: &SigningKey) -> Self { unreachable!() }
    }
}

mod foreign_trait {
    use p256::ecdsa::{SigningKey, VerifyingKey};

    trait From<T> {
        fn from(value: T) -> Self;
    }
    impl From<&SigningKey> for VerifyingKey {
        fn from(_: &SigningKey) -> Self { unreachable!() }
    }
    fn lookalike(key: &SigningKey) {
        let _ = VerifyingKey::from(key);
    }
}
