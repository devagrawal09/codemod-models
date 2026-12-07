import rsa
from ecdsa import SigningKey

def make():
    # Tier-2 PyPI: nbits is passed, so this is not an absent default.
    rsa.newkeys(2048)
    # Absent rule: no curve, so SigningKey.generate defaults to NIST192p.
    SigningKey.generate()
