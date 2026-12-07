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

pub fn receive_upload(bytes: &[u8]) -> Result<ServerRegistration<Suite>, opaque_ke::errors::ProtocolError> {
    use opaque_ke::RegistrationUpload as Upload;
    let record = Upload::<Suite>::deserialize(bytes)?;
    Ok(ServerRegistration::finish(record))
}

pub fn receive_response(bytes: &[u8]) -> RegistrationResponse<Suite> {
    opaque_ke::RegistrationResponse::<Suite>::deserialize(bytes).unwrap()
}

pub fn receive_server_key(bytes: &[u8]) -> opaque_ke::keypair::PublicKey<Ristretto255> {
    opaque_ke::keypair::PublicKey::<Ristretto255>::deserialize(bytes).unwrap()
}

pub fn check_client(bytes: &[u8], message: CredentialFinalization<Suite>) -> Result<(), ()> {
    let server = ServerLogin::<Suite>::deserialize(bytes).map_err(|_| ())?;
    server.finish(message, ServerLoginParameters::default()).map_err(|_| ())?;
    Ok(())
}

pub fn decode_blind(bytes: &[u8]) -> RegistrationRequest<Suite> {
    RegistrationRequest::<Suite>::deserialize(bytes).unwrap()
}

pub fn decode_finalization(bytes: &[u8]) -> CredentialFinalization<Suite> {
    CredentialFinalization::<Suite>::deserialize(bytes).unwrap()
}

mod app_record {
    pub struct RegistrationUpload;
    impl RegistrationUpload {
        pub fn deserialize(_: &[u8]) -> Self { Self }
    }
}

pub fn local_record(bytes: &[u8]) -> app_record::RegistrationUpload {
    app_record::RegistrationUpload::deserialize(bytes)
}

mod unrelated {
    pub trait CipherSuite { type KeyExchange; }
    pub struct Suite;
    pub struct TripleDh;

    impl CipherSuite for Suite {
        type KeyExchange = TripleDh;
    }
}

mod alternate {
    use opaque_ke::ciphersuite::CipherSuite as ProtocolSuite;
    use opaque_ke::{Curve25519 as Group, TripleDh as Exchange};
    pub struct Suite;

    impl ProtocolSuite for Suite {
        type OprfCs = opaque_ke::Ristretto255;
        type KeyExchange = Exchange<Group, sha2::Sha512>;
        type Ksf = argon2::Argon2<'static>;
    }
}
