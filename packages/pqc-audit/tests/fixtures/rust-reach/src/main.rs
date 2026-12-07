#[tokio::main]
async fn main() { helper(); }

fn helper() { rust_reach::public_api(); sign(); }

fn sign() {
    let key: ring::signature::Ed25519KeyPair = unimplemented!();
    let _ = key.sign(b"fixture");
}

mod nested {
    pub fn main() {
        let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
    }
}

pub fn binary_pub() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

#[actix_web::get("/signed")]
async fn actix_handler() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

#[poem::handler]
async fn poem_handler() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

#[local::get("/not-a-route")]
fn not_a_handler() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}

fn router() {
    axum::Router::new().route("/signed", axum::routing::get(axum_handler));
    axum::Router::new().route("/closure", axum::routing::get(|| async {
        let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
    }));
    local::Router::new().route("/not-a-route", local::get(not_a_handler));
}

async fn axum_handler() {
    let _ = ring::signature::Ed25519KeyPair::from_seed_unchecked(&[0u8; 32]);
}
