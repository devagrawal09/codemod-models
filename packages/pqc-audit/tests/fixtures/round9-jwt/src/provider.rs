use jsonwebtoken::{decode, jwk::Jwk, DecodingKey, Validation};

type Claims = String;
type Error = jsonwebtoken::errors::Error;
struct Provider(Validation);
trait Login {
    async fn login(&self, token: &str, selected: Option<&Jwk>, keys: &[Jwk]) -> Result<usize, Error>;
}
impl Login for Provider {
    async fn login(&self, token: &str, selected: Option<&Jwk>, keys: &[Jwk]) -> Result<usize, Error> {
        let claims = self.validate(token, selected, keys).await?;
        Ok(claims.len())
    }
}
impl Provider {
    async fn validate(&self, token: &str, selected: Option<&Jwk>, keys: &[Jwk]) -> Result<Claims, Error> {
        let claims = if let Some(key) = selected {
            self.decode_one(token, key)?
        } else {
            self.decode_any(token, keys).await?
        };
        Ok(claims)
    }
    async fn decode_any(&self, token: &str, keys: &[Jwk]) -> Result<Claims, Error> {
        if let Ok(claims) = self.try_keys(token, keys) {
            return Ok(claims);
        }
        self.try_keys(token, keys)
    }
    fn try_keys(&self, token: &str, keys: &[Jwk]) -> Result<Claims, Error> {
        for key in keys {
            match self.decode_one(token, key) {
                Ok(claims) => return Ok(claims),
                Err(_) => continue,
            }
        }
        unreachable!()
    }
    fn decode_one(&self, token: &str, key: &Jwk) -> Result<Claims, Error> {
        let key = DecodingKey::from_jwk(key)?;
        let token = decode::<Claims>(token, &key, &self.0)?;
        Ok(token.claims)
    }
}

struct Lookalike;
impl Lookalike {
    fn decode_one(&self, token: &str, _key: &Jwk) -> Claims {
        token.to_owned()
    }
    fn parse(&self, token: &str, key: &Jwk) -> Claims {
        self.decode_one(token, key)
    }
}
