from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.asymmetric.ed448 import Ed448PrivateKey
from cryptography.hazmat.primitives.asymmetric import rsa
from helpers import (
    LocalKey, apply_signature, conditional, disagrees, discarded, relay,
    replace_in_branch, serialize, stored_in_container,
)


def issue(choose, unknown_receiver):
    first = Ed25519PrivateKey.generate()
    second = Ed448PrivateKey.generate()
    rsa_key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    relay(first, b"one")
    conditional(second, b"two", choose)
    serialize(rsa_key)
    relay(LocalKey(), b"local")
    conditional(unknown_receiver, b"unknown", choose)
    discarded(first, b"dropped")
    disagrees(first, b"mixed", choose)
    replace_in_branch(first, b"shadowed", choose)
    apply_signature(message=b"keyword", receiver=second)
    stored_in_container(first, b"container")


from helpers import attach_signature, branch_operations, conditional_expression, implicit_none
from jwcrypto.jws import JWS


def typed_inputs(signer: Ed25519PrivateKey, jws: JWS, jwk, choose, algorithm):
    conditional_expression(signer, b"typed", choose)
    implicit_none(signer, b"implicit", choose)
    attach_signature(jws, jwk, "ES384")
    attach_signature(jws, jwk, algorithm)
    branch_operations(signer, b"mixed operation", choose)
