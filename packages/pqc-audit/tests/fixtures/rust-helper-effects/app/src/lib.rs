use provider::Client;

pub async fn route(client: Client<'_>, token: &str) -> Option<String> {
    match client.verify_to_response(token).await {
        Ok(response) => Some(response),
        Err(_) => None,
    }
}

pub async fn inline(client: Client<'_>, token: &str) -> Option<String> {
    client.verify_inline(token).await.ok()
}

pub async fn deferred(client: Client<'_>, token: &str) {
    let _future = client.verify_to_response(token);
    client.unused_future(token).await;
    client.unused_callback(token).await;
}

struct Decoy;
impl Decoy {
    async fn verify_to_response(&self, _: &str) -> Option<String> { None }
}
pub async fn lookalike(client: Client<'_>, token: &str) -> Option<String> {
    let client = Decoy;
    client.verify_to_response(token).await
}
