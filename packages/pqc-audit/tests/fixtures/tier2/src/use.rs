use openidconnect::IdTokenVerifier;
use webrtc::peer_connection::RTCPeerConnection;

/// No allow-list: IdTokenVerifier::new_public_client defaults to RS256.
pub fn id_token() {
    let _verifier = IdTokenVerifier::new_public_client("client", "https://issuer.example");
}

/// No certificate configured: RTCPeerConnection::new generates ECDSA P-256.
pub fn peer() {
    let _pc = RTCPeerConnection::new(());
}
