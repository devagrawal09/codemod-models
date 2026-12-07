use opaque_ke::ciphersuite::CipherSuite;
use opaque_ke::keypair::PrivateKey;
use opaque_ke::{ClientLogin, ClientRegistration, ClientRegistrationFinishParameters, RegistrationResponse};
use opaque_ke::{CredentialFinalization, CredentialRequest, RegistrationRequest, RegistrationUpload};
use opaque_ke::{Ristretto255, ServerLogin, ServerLoginParameters, ServerRegistration, ServerSetup, TripleDh};
use rand::rngs::OsRng;

pub struct Suite;

impl CipherSuite for Suite {
    type OprfCs = Ristretto255;
    type KeyExchange = TripleDh<Ristretto255, sha2::Sha512>;
    type Ksf = argon2::Argon2<'static>;
}

pub fn setup() -> ServerSetup<Suite> {
    let mut rng = OsRng;
    ServerSetup::<Suite>::new(&mut rng)
}

pub fn register_start(password: &[u8]) -> ClientRegistration<Suite> {
    let mut rng = OsRng;
    let start = ClientRegistration::<Suite>::start(&mut rng, password).unwrap();
    start.state
}

pub fn register_finish(client: ClientRegistration<Suite>, password: &[u8], response: RegistrationResponse<Suite>) -> RegistrationUpload<Suite> {
    let mut rng = OsRng;
    client.finish(&mut rng, password, response, ClientRegistrationFinishParameters::default()).unwrap().message
}

pub fn register_respond(setup: &ServerSetup<Suite>, request: RegistrationRequest<Suite>, id: &[u8]) -> Vec<u8> {
    let response = ServerRegistration::<Suite>::start(setup, request, id).unwrap();
    response.message.serialize().to_vec()
}

pub fn register_store(upload: RegistrationUpload<Suite>) -> ServerRegistration<Suite> {
    ServerRegistration::<Suite>::finish(upload)
}

pub fn login_start(password: &[u8]) -> ClientLogin<Suite> {
    let mut rng = OsRng;
    ClientLogin::<Suite>::start(&mut rng, password).unwrap().state
}

pub fn login_respond(setup: &ServerSetup<Suite>, file: Option<ServerRegistration<Suite>>, request: CredentialRequest<Suite>, id: &[u8]) -> ServerLogin<Suite> {
    let mut rng = OsRng;
    ServerLogin::start(&mut rng, setup, file, request, id, ServerLoginParameters::default()).unwrap().state
}

pub fn login_verify(server: ServerLogin<Suite>, finalization: CredentialFinalization<Suite>) -> Vec<u8> {
    server.finish(finalization, ServerLoginParameters::default()).unwrap().session_key.to_vec()
}

pub fn server_key(bytes: &[u8]) -> PrivateKey<Ristretto255> {
    PrivateKey::<Ristretto255>::deserialize(bytes).unwrap()
}

pub struct SessionCache;

impl SessionCache {
    pub fn start() -> Self {
        SessionCache
    }
}

pub fn cache() -> SessionCache {
    SessionCache::start()
}
