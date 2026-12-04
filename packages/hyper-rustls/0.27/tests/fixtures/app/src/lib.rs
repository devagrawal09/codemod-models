use hyper_rustls::HttpsConnectorBuilder;

pub fn connector() {
    let _c = HttpsConnectorBuilder::new()
        .with_native_roots()
        .unwrap()
        .https_only()
        .enable_http1()
        .build();
}

pub fn mixed() {
    let _c = HttpsConnectorBuilder::new()
        .with_webpki_roots()
        .https_or_http()
        .enable_http1()
        .build();
}
