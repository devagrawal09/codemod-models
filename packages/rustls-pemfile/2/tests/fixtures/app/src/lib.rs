use rustls_pemfile::{certs as read_certificates, Item};
use std::io::BufReader;

pub fn load(data: &[u8]) -> usize {
    let mut reader = BufReader::new(data);
    read_certificates(&mut reader).count()
}

pub fn key(data: &[u8]) -> bool {
    let mut reader = BufReader::new(data);
    matches!(rustls_pemfile::read_one(&mut reader), Ok(Some(Item::Pkcs8Key(_))))
}

pub fn load_key(data: &[u8]) -> bool {
    let mut reader = BufReader::new(data);
    rustls_pemfile::private_key(&mut reader).unwrap().is_some()
}

struct LocalReader;

impl LocalReader {
    fn certs(&self) {}
    fn private_key(&self) {}
}

fn lookalikes(reader: &LocalReader) {
    reader.certs();
    reader.private_key();
}
