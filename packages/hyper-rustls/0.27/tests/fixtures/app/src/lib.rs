use hyper_rustls::HttpsConnectorBuilder;

pub fn connector() {
    let _c = HttpsConnectorBuilder::new()
        .with_native_roots()
        .unwrap()
        .https_only()
        .enable_http1()
        .build();
}
