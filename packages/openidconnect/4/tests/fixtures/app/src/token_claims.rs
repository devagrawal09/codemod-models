use openidconnect::{IdToken, IdTokenVerifier, Nonce, UserInfoJsonWebToken};
use openidconnect::core::{
    CoreGenderClaim, CoreIdToken as Token, CoreIdTokenVerifier, CoreJsonWebKey,
    CoreJweContentEncryptionAlgorithm, CoreJwsSigningAlgorithm, CoreUserInfoJsonWebToken,
    CoreUserInfoVerifier,
};
use openidconnect::EmptyAdditionalClaims;

pub fn core_id(token: &Token, verifier: &CoreIdTokenVerifier<'_>, nonce: &Nonce) {
    let _ = token.claims(verifier, nonce);
    let _ = token.signing_alg();
    let _ = token.signing_key(verifier);
}

pub fn owned(token: Token, verifier: &CoreIdTokenVerifier<'_>, nonce: &Nonce) {
    let _ = token.into_claims(verifier, nonce);
}

pub fn generic_id(
    token: &IdToken<EmptyAdditionalClaims, CoreGenderClaim, CoreJweContentEncryptionAlgorithm, CoreJwsSigningAlgorithm>,
    verifier: &IdTokenVerifier<CoreJsonWebKey>,
    nonce: &Nonce,
) {
    let _ = token.claims(verifier, nonce);
}

pub fn userinfo(
    core: CoreUserInfoJsonWebToken,
    generic: UserInfoJsonWebToken<EmptyAdditionalClaims, CoreGenderClaim, CoreJweContentEncryptionAlgorithm, CoreJwsSigningAlgorithm>,
    verifier: &CoreUserInfoVerifier<'_>,
) {
    let _ = core.claims(verifier);
    let _ = generic.claims(verifier);
}

struct LocalToken;
impl LocalToken {
    fn claims(&self) -> bool { false }
    fn into_claims(self) -> bool { false }
}
fn local(token: LocalToken) {
    let _ = token.claims();
    let _ = token.into_claims();
}

pub fn generic_owned(
    token: IdToken<EmptyAdditionalClaims, CoreGenderClaim, CoreJweContentEncryptionAlgorithm, CoreJwsSigningAlgorithm>,
    verifier: &IdTokenVerifier<CoreJsonWebKey>,
    nonce: &Nonce,
) {
    let _ = token.into_claims(verifier, nonce);
}
