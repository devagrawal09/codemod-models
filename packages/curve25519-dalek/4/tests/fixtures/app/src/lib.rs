use curve25519_dalek::edwards::{CompressedEdwardsY, EdwardsPoint};
use curve25519_dalek::montgomery::MontgomeryPoint;

pub fn exchange(secret: [u8; 32]) -> MontgomeryPoint {
    MontgomeryPoint::mul_base_clamped(secret)
}

pub fn point(bytes: &[u8]) -> bool {
    CompressedEdwardsY::from_slice(bytes).is_ok()
}

pub fn edwards(secret: [u8; 32]) -> EdwardsPoint {
    EdwardsPoint::mul_base_clamped(secret)
}
