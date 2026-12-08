use ironrdp_tokio::connect_finalize as rdp_finish;

async fn finish(
    upgraded: ironrdp_tokio::Upgraded,
    connector: ironrdp_connector::ClientConnector,
    framed: &mut ironrdp_tokio::Framed<impl ironrdp_tokio::FramedRead + ironrdp_tokio::FramedWrite>,
    network: &mut impl ironrdp_tokio::NetworkClient,
    name: ironrdp_connector::ServerName,
    peer: Vec<u8>,
) {
    let _ = rdp_finish(upgraded, connector, framed, network, name, peer, None).await;
}

mod local {
    async fn connect_finalize(_: Vec<u8>) {}
    async fn lookalike(peer: Vec<u8>) {
        connect_finalize(peer).await;
    }
}

async fn qualified_lookalike() {
    mod ironrdp_tokio {
        pub async fn connect_finalize() {}
    }
    ironrdp_tokio::connect_finalize().await;
}
