use x509_parser::prelude::*;

pub fn parse(der: &[u8]) -> bool {
    parse_x509_certificate(der).is_ok()
}
