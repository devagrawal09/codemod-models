use rustls_pemfile::{certs, Item};
use std::io::BufReader;

pub fn load(data: &[u8]) -> usize {
    let mut reader = BufReader::new(data);
    rustls_pemfile::certs(&mut reader).count()
}

pub fn key(data: &[u8]) -> bool {
    let mut reader = BufReader::new(data);
    matches!(rustls_pemfile::read_one(&mut reader), Ok(Some(Item::Pkcs8Key(_))))
}
