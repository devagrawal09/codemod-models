use jsonwebtoken::{DecodingKey, Validation};

type Claims = String;
type Error = jsonwebtoken::errors::Error;

pub fn verify(token: &str, key: &DecodingKey, validation: &Validation) -> Result<Claims, Error> {
    Ok(jsonwebtoken::decode::<Claims>(token, key, validation)?.claims)
}

fn response(claims: Claims) -> String { claims }

pub struct Client<'a>(pub &'a DecodingKey, pub &'a Validation);
impl Client<'_> {
    async fn retry<T>(&self, action: impl Fn() -> Result<T, Error>) -> Result<T, Error> {
        match action() {
            Err(_) => action(),
            result => result,
        }
    }
    pub async fn verify_token(&self, token: &str) -> Result<Claims, Error> {
        self.retry(|| verify(token, self.0, self.1)).await
    }
    pub async fn verify_to_response(&self, token: &str) -> Result<String, Error> {
        let claims = self.verify_token(token).await?;
        Ok(response(claims))
    }
    pub async fn verify_inline(&self, token: &str) -> Result<Claims, Error> {
        self.retry(|| Ok(jsonwebtoken::decode::<Claims>(token, self.0, self.1)?.claims)).await
    }
    pub async fn unused_future(&self, token: &str) {
        let _future = self.retry(|| verify(token, self.0, self.1));
    }
    async fn parked<T>(&self, action: impl Fn() -> Result<T, Error>) -> impl Fn() -> Result<T, Error> {
        action
    }
    pub async fn unused_callback(&self, token: &str) {
        let _pending = self.parked(|| verify(token, self.0, self.1)).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn asserted() {
        let (token, key, validation) = unimplemented!();
        assert!(verify(token, key, validation).is_ok());
    }
    #[test]
    fn shadowed_function() {
        fn verify() -> Result<(), ()> { Ok(()) }
        assert!(verify().is_ok());
    }
    #[test]
    fn parked_macro() {
        macro_rules! assert { ($expr:expr) => {{ let _parked = || $expr; }} }
        let (token, key, validation) = unimplemented!();
        assert!(verify(token, key, validation).is_ok());
    }
}
