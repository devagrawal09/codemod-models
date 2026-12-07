from cryptography.hazmat.primitives.asymmetric.ed448 import Ed448PrivateKey
from signing import sign_payload


def test_sign():
    return issue_for_test()


def issue_for_test():
    key = Ed448PrivateKey.generate()
    return sign_payload(key, b"test")
