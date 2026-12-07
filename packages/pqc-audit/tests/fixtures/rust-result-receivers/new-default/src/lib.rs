pub fn issue() {
    let issued = rcgen::generate_simple_self_signed(vec![]).unwrap();
    let _ = issued.signing_key.serialize_der();
}
