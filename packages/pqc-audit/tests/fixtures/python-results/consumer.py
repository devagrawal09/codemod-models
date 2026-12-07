from factory import Pretender, maybe, mixed, read_key as fetch, stop
from cryptography.hazmat.primitives.asymmetric import ec as curves

def consume(data):
    key = fetch(data)
    if not isinstance(key, curves.EllipticCurvePrivateKey):
        stop("unexpected key type")
    public = key.public_key()
    public.public_numbers()
    key.private_numbers()

def against_lookalikes(data):
    Pretender().public_key().public_numbers()
    mixed(data, True).private_numbers()
    maybe(data, True).public_key().public_numbers()

def not_terminal(data):
    key = fetch(data)
    if not isinstance(key, curves.EllipticCurvePrivateKey):
        print("not a guard")
    key.private_numbers()

def rebound(data):
    key = fetch(data)
    if not isinstance(key, curves.EllipticCurvePrivateKey):
        raise ValueError()
    key = Pretender()
    key.private_numbers()

def narrowed_branch(key):
    if isinstance(key, curves.EllipticCurvePrivateKey):
        key.public_key().public_numbers()
    key.public_key().public_numbers()

def shadowed_guard(key, isinstance):
    if isinstance(key, curves.EllipticCurvePrivateKey):
        key.public_key().public_numbers()

def conditionally_replaced(data, choice):
    key = Pretender()
    if choice:
        key = fetch(data)
    key.private_numbers()

import factory as factories

def qualified(data):
    return factories.read_key(data).private_numbers()

def annotated(key: curves.EllipticCurvePrivateKey):
    return key.public_key().public_numbers()
