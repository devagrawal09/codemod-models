use rustls_native_certs::load_native_certs as system_roots;
fn roots() {
    let report = system_roots();
    let _ = report.certs;
}
fn load_native_certs() {}
fn unrelated() { load_native_certs(); }
